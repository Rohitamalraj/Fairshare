import { serve } from '@hono/node-server'
import { readFileSync } from 'node:fs'
import { Hono, type Context } from 'hono'
import { logger } from 'hono/logger'
import { bodyLimit } from 'hono/body-limit'
import { matchBrand, searchBrands, verdict } from './services/fairEngine.js'
import { detectBrands, visionConfigured } from './services/vision.js'
import { confirmOrder, OrderError, prepareSell, prepareSwap } from './services/orders.js'
import { getPortfolio } from './services/portfolio.js'
import { brandProof, marketProof } from './services/proof.js'
import { market, tokenLogos as tokenLogos_ } from './services/market.js'
import { pushConfigured, registerPushToken, sendPush } from './services/push.js'
import { startScheduler } from './jobs/scheduler.js'
import { AuthError, issueNonce, sessionWallet, signOut, verifySignIn } from './services/auth.js'
import { BasketError, getBasket, getHistory, removeItem, setSchedule, upsertItem } from './services/basket.js'

const app = new Hono()
app.use(logger())

app.get('/health', (c) => c.json({ ok: true, version: '0.2.0' }))
// Shown in the wallet's consent sheet: the identity uri points here once the API is hosted.
const ICON = readFileSync(new URL('../public/icon.png', import.meta.url))
app.get('/icon.png', (c) => c.body(ICON, 200, { 'content-type': 'image/png', 'cache-control': 'public, max-age=86400' }))

// Digital Asset Links: lets a wallet verify that the Android app fun.fairshare.app really belongs to this site
// (Mobile Wallet Adapter dapp identity). Certificates: release key, and the debug key used by development builds.
const APP_CERTS = [
  '1B:E3:13:40:5F:AF:FC:42:EE:F0:57:27:13:87:AA:21:AA:F5:0E:51:9B:58:72:7B:7A:3E:E2:48:27:25:3C:DC',
  'FA:C6:17:45:DC:09:03:78:6F:B9:ED:E6:2A:96:2B:39:9F:73:48:F0:BB:6F:89:9B:83:32:66:75:91:03:3B:9C',
]
app.get('/.well-known/assetlinks.json', (c) =>
  c.json([{ relation: ['delegate_permission/common.handle_all_urls', 'delegate_permission/common.get_login_creds'], target: { namespace: 'android_app', package_name: 'fun.fairshare.app', sha256_cert_fingerprints: APP_CERTS } }]),
)

app.get('/brands/search', (c) => c.json(searchBrands(c.req.query('q') ?? '')))

// Photo → brand candidates, query mode=product|receipt. Image (JPEG/PNG/WebP, ≤ 2 MB) as either
// JSON { imageBase64, mimeType } (used by the app) or multipart field "image" (used by scripts).
// The image is held in memory only for the vision call; only matched brand names are logged.
const MAX_IMAGE = 2 * 1024 * 1024
const IMAGE_TYPES = /^image\/(jpeg|png|webp)$/
async function readImage(c: Context): Promise<{ bytes: Uint8Array; type: string } | { error: string; status: 400 | 413 | 415 }> {
  if ((c.req.header('content-type') ?? '').includes('application/json')) {
    const body = (await c.req.json().catch(() => null)) as { imageBase64?: unknown; mimeType?: unknown } | null
    if (typeof body?.imageBase64 !== 'string') return { error: 'send { imageBase64, mimeType }', status: 400 }
    const type = String(body.mimeType ?? 'image/jpeg')
    if (!IMAGE_TYPES.test(type)) return { error: 'image must be JPEG, PNG or WebP', status: 415 }
    const bytes = new Uint8Array(Buffer.from(body.imageBase64, 'base64'))
    if (bytes.length === 0) return { error: 'empty image', status: 400 }
    if (bytes.length > MAX_IMAGE) return { error: 'image too large (max 2 MB)', status: 413 }
    return { bytes, type }
  }
  const form = await c.req.parseBody().catch(() => null)
  const file = form?.image
  if (!(file instanceof File)) return { error: 'send the photo as multipart field "image"', status: 400 }
  if (!IMAGE_TYPES.test(file.type)) return { error: 'image must be JPEG, PNG or WebP', status: 415 }
  return { bytes: new Uint8Array(await file.arrayBuffer()), type: file.type }
}

// body cap ~3 MB: a 2 MB image grows by a third when base64-encoded
app.post('/snap', bodyLimit({ maxSize: 3 * 1024 * 1024, onError: (c) => c.json({ error: 'image too large (max 2 MB)' }, 413) }), async (c) => {
  if (!visionConfigured()) return c.json({ error: 'camera search is not configured on this server' }, 503)
  const mode = c.req.query('mode') === 'receipt' ? 'receipt' : 'product'
  const img = await readImage(c)
  if ('error' in img) return c.json({ error: img.error }, img.status)
  const started = Date.now()
  try {
    const detected = await detectBrands(img.bytes, img.type, mode)
    console.log(`snap: ${Math.round(img.bytes.length / 1024)} KB ${img.type}, vision ${Date.now() - started} ms via ${detected.provider}`)
    const seen = new Set<string>()
    const candidates = []
    const unmatched = []
    for (const d of detected) {
      const m = matchBrand(d.name)
      if (!m) { unmatched.push(d.name); continue }
      if (seen.has(m.rwaId)) continue
      seen.add(m.rwaId)
      candidates.push({ ...m, detected: d.name, confidence: d.confidence })
    }
    console.log(`snap(${mode}): ${candidates.map((x) => x.brand).join(', ') || 'no match'}${unmatched.length ? ` | unmatched: ${unmatched.join(', ')}` : ''}`)
    return c.json({ candidates, unmatched })
  } catch (e) {
    console.error(`snap failed after ${Date.now() - started} ms (${Math.round(img.bytes.length / 1024)} KB ${img.type}):`, (e as Error).message)
    return c.json({ error: 'could not analyse the photo, try again or search instead' }, 502)
  }
})

app.get('/verdict/:rwaId', async (c) => {
  const amountUsd = Number(c.req.query('amountUsd') ?? 5)
  if (!(amountUsd > 0 && amountUsd <= 10_000)) return c.json({ error: 'amountUsd must be 0–10000' }, 400)
  const maxImpactPct = c.req.query('maxImpactPct') ? Number(c.req.query('maxImpactPct')) : undefined
  try {
    const v = await verdict(c.req.param('rwaId'), amountUsd, maxImpactPct ? { maxImpactPct } : {})
    return v ? c.json(v) : c.json({ error: 'unknown brand' }, 404)
  } catch (e) {
    console.error(e)
    return c.json({ error: 'market data unavailable, try again' }, 503)
  }
})

// Buy flow: returns an unsigned swap transaction for the user's wallet to sign; never touches keys.
async function order(c: Context, fn: (body: any) => Promise<unknown>) {
  const body = await c.req.json().catch(() => ({}))
  try {
    return c.json(await fn(body))
  } catch (e) {
    if (e instanceof OrderError || e instanceof BasketError || e instanceof AuthError) return c.json({ error: e.message }, e.status)
    console.error(`${c.req.path} failed:`, (e as Error).message)
    return c.json({ error: 'Something went wrong on our side. Try again.' }, 502)
  }
}
app.post('/orders/prepare-swap', async (c) =>
  order(c, async (b) => {
    const out = await prepareSwap(b)
    console.log(`prepare-swap: $${out.amountUsd} -> ${out.symbol}, impact ${out.priceImpactPct.toFixed(3)}%`)
    return out
  }),
)
app.post('/orders/prepare-sell', async (c) =>
  order(c, async (b) => {
    const out = await prepareSell(b)
    console.log(`prepare-sell: ${out.qtyUi} ${out.symbol} -> $${out.amountUsd.toFixed(2)}, impact ${out.priceImpactPct.toFixed(3)}%`)
    return out
  }),
)
// Sign-In With Solana: nonce → wallet signs → session token. Routes below that touch a user's data use the
// session's wallet, never a wallet named in the request.
app.post('/auth/nonce', (c) => c.json(issueNonce()))
app.post('/auth/verify', async (c) => {
  const b: any = await c.req.json().catch(() => ({}))
  try {
    return c.json(verifySignIn(b))
  } catch (e) {
    if (e instanceof AuthError) return c.json({ error: e.message }, e.status)
    console.error('auth verify failed:', (e as Error).message)
    return c.json({ error: 'could not verify the sign-in, try again' }, 400)
  }
})
app.post('/auth/signout', (c) => {
  signOut(c.req.header('authorization'))
  return c.json({ ok: true })
})
function me(c: Context): string {
  const w = sessionWallet(c.req.header('authorization'))
  if (!w) throw new AuthError('Sign in with your wallet first.')
  return w
}

// Recording a trade in someone's history needs their session; anyone may still poll a signature's status.
app.post('/orders/confirm', async (c) =>
  order(c, (b) => {
    const w = sessionWallet(c.req.header('authorization'))
    return confirmOrder(w && b.wallet === w ? b : { ...b, wallet: undefined })
  }),
)

// Weekly Fair SIP basket. GET runs a live verdict per item, so it can take a few seconds.
async function sip(c: Context, fn: () => unknown) {
  try {
    return c.json(await fn())
  } catch (e) {
    if (e instanceof AuthError) return c.json({ error: e.message }, e.status)
    if (e instanceof BasketError) return c.json({ error: e.message }, e.status)
    console.error('basket failed:', (e as Error).message)
    return c.json({ error: 'could not load your Fair SIP, try again' }, 502)
  }
}
app.get('/basket', (c) => sip(c, () => getBasket(me(c))))
app.post('/basket', async (c) => {
  const body: any = await c.req.json().catch(() => ({}))
  return sip(c, () => upsertItem({ ...body, wallet: me(c) }))
})
app.delete('/basket', async (c) => {
  const body: any = await c.req.json().catch(() => ({}))
  return sip(c, () => removeItem({ ...body, wallet: me(c) }))
})
app.patch('/basket/schedule', async (c) => {
  const body: any = await c.req.json().catch(() => ({}))
  return sip(c, () => setSchedule({ ...body, wallet: me(c) }))
})
// Market overview: logos, prices, 24 h change and 7-day sparklines for every brand (one cached CoinGecko call).
app.get('/market', async (c) => {
  try {
    const [m, tokenLogos] = await Promise.all([market(), tokenLogos_()])
    return c.json({ ...m, tokenLogos })
  } catch (e) {
    console.error('market failed:', (e as Error).message)
    return c.json({ error: 'market data unavailable, try again' }, 503)
  }
})

// "Saved by Fairshare": cost of the wrong token vs Fairshare's pick, per brand and market-wide.
app.get('/proof', (c) => c.json(marketProof()))
app.get('/proof/:rwaId', async (c) => {
  try {
    const p = await brandProof(c.req.param('rwaId'))
    return p ? c.json(p) : c.json({ error: 'unknown brand' }, 404)
  } catch (e) {
    console.error('proof failed:', (e as Error).message)
    return c.json({ error: 'market data unavailable, try again' }, 503)
  }
})

// Push: the app registers its Firebase device token; /push/test sends a sample alert (for demos).
app.post('/push/register', async (c) => {
  const b: any = await c.req.json().catch(() => ({}))
  try {
    registerPushToken(me(c), b.token)
    return c.json({ ok: true, enabled: pushConfigured() })
  } catch (e) {
    if (e instanceof AuthError) return c.json({ error: e.message }, e.status)
    return c.json({ error: (e as Error).message }, 400)
  }
})
app.post('/push/test', async (c) => {
  const b: any = await c.req.json().catch(() => ({}))
  try {
    const wallet = me(c)
    if (!pushConfigured()) return c.json({ error: 'push is not configured on this server' }, 503)
    const basket = await getBasket(wallet)
    const i = basket.items.find((x) => x.status === 'BUY_NOW') ?? basket.items[0]
    const ok = await sendPush(
      wallet,
      i
        ? { title: `Fair price now: buy $${i.weeklyUsd} of ${i.brand}?`, body: `${i.verdictText ?? ''} Tap to review.`.trim(), data: { rwaId: i.rwaId, amount: String(i.weeklyUsd) } }
        : { title: 'Fairshare alerts are on', body: 'We will tell you when a brand in your Fair SIP is at a fair price.' },
    )
    return ok ? c.json({ ok: true }) : c.json({ error: 'no push token for this wallet yet; open the app and allow notifications' }, 409)
  } catch (e) {
    if (e instanceof AuthError) return c.json({ error: e.message }, e.status)
    console.error('push test failed:', (e as Error).message)
    return c.json({ error: 'could not send the test notification' }, 502)
  }
})

app.get('/history', (c) => sip(c, () => getHistory(me(c))))
// Live holdings from chain, priced now, with P/L for trades made here. Reads the RPC, so a second or two.
app.get('/portfolio', (c) => order(c, async () => getPortfolio(me(c))))

const port = Number(process.env.PORT ?? 8787)
serve({ fetch: app.fetch, port }, (info) => console.log(`fairshare-server listening on :${info.port}`))
startScheduler()
// Insights: compute the market-wide proof right after boot and refresh it before it goes stale, so no user waits.
setTimeout(() => marketProof(), 5_000)
setInterval(() => marketProof(), 25 * 60_000)
