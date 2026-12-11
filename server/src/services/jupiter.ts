const KEY = process.env.JUPITER_API_KEY?.trim()
// With a portal.jup.ag key use api.jup.ag (higher limits); otherwise the free lite-api.
const SWAP = KEY ? 'https://api.jup.ag/swap/v1' : (process.env.JUPITER_SWAP_BASE ?? 'https://lite-api.jup.ag/swap/v1')
const HEADERS: Record<string, string> = KEY ? { 'x-api-key': KEY } : {}
export const USDC = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'

export type Quote = { outAmount: string; priceImpactPct: number; routeLabels: string[]; raw: any }
export type QuoteResult = { quote: Quote | null; reason: 'OK' | 'NO_ROUTE' | 'UNAVAILABLE' }

// Serial queue: the free API drops bursts of parallel quotes (seen 9 Dec 2026), so space calls out.
const GAP_MS = KEY ? 100 : 350
let chain: Promise<unknown> = Promise.resolve()
function queued<T>(fn: () => Promise<T>): Promise<T> {
  const run = chain.then(fn, fn)
  chain = run.then(() => new Promise((r) => setTimeout(r, GAP_MS)), () => new Promise((r) => setTimeout(r, GAP_MS)))
  return run
}

type Attempt = { ok: true; j: any } | { ok: false; noRoute: boolean }
async function fetchQuote(url: string): Promise<Attempt> {
  for (let i = 0; i < 3; i++) {
    try {
      const r = await queued(() => fetch(url, { headers: HEADERS }))
      if (r.ok) return { ok: true, j: await r.json() }
      const body = await r.text()
      if (r.status === 400 && /NO_ROUTES_FOUND|COULD_NOT_FIND_ANY_ROUTE|TOKEN_NOT_TRADABLE/.test(body)) return { ok: false, noRoute: true }
      // 429 / 5xx: back off and retry
    } catch {}
    await new Promise((r) => setTimeout(r, 500 * 2 ** i))
  }
  return { ok: false, noRoute: false }
}

const cache = new Map<string, { at: number; res: QuoteResult }>()

/** USDC → mint quote. maxAccounts=33 returns NO_ROUTES_FOUND for Ondo tokens (measured 9 Dec 2026), so fall back to no limit. */
export async function quoteBuy(mint: string, amountUsd: number, opts: { fresh?: boolean } = {}): Promise<QuoteResult> {
  const key = `${mint}:${amountUsd}`
  const c = cache.get(key)
  if (!opts.fresh && c && Date.now() - c.at < 30_000) return c.res

  let res: QuoteResult = { quote: null, reason: 'NO_ROUTE' }
  let sawUnavailable = false
  for (const extra of ['&maxAccounts=33', '']) {
    const a = await fetchQuote(`${SWAP}/quote?inputMint=${USDC}&outputMint=${mint}&amount=${Math.round(amountUsd * 1e6)}&slippageBps=50${extra}`)
    if (a.ok) {
      const j = a.j
      res = { quote: { outAmount: j.outAmount, priceImpactPct: Number(j.priceImpactPct) * 100, routeLabels: (j.routePlan ?? []).map((s: any) => s.swapInfo?.label).filter(Boolean), raw: j }, reason: 'OK' }
      break
    }
    if (!a.noRoute) sawUnavailable = true
  }
  if (!res.quote && sawUnavailable) res = { quote: null, reason: 'UNAVAILABLE' }
  // don't cache transient failures
  if (res.reason !== 'UNAVAILABLE') cache.set(key, { at: Date.now(), res })
  return res
}

/** mint → USDC quote for selling `rawAmount` base units. Always fresh: a sale is about to be signed. */
export async function quoteSell(mint: string, rawAmount: bigint): Promise<QuoteResult> {
  let sawUnavailable = false
  for (const extra of ['&maxAccounts=33', '']) {
    const a = await fetchQuote(`${SWAP}/quote?inputMint=${mint}&outputMint=${USDC}&amount=${rawAmount}&slippageBps=50${extra}`)
    if (a.ok) {
      const j = a.j
      return { quote: { outAmount: j.outAmount, priceImpactPct: Number(j.priceImpactPct) * 100, routeLabels: (j.routePlan ?? []).map((s: any) => s.swapInfo?.label).filter(Boolean), raw: j }, reason: 'OK' }
    }
    if (!a.noRoute) sawUnavailable = true
  }
  return { quote: null, reason: sawUnavailable ? 'UNAVAILABLE' : 'NO_ROUTE' }
}

/** Builds the unsigned swap transaction for a quote. The user's wallet signs it; the server never holds keys. */
export async function buildSwap(quoteResponse: any, userPublicKey: string): Promise<{ swapTransaction: string; lastValidBlockHeight: number }> {
  const r = await queued(() =>
    fetch(`${SWAP}/swap`, {
      method: 'POST',
      headers: { ...HEADERS, 'content-type': 'application/json' },
      body: JSON.stringify({
        quoteResponse,
        userPublicKey,
        dynamicComputeUnitLimit: true,
        prioritizationFeeLamports: { priorityLevelWithMaxLamports: { priorityLevel: 'medium', maxLamports: 200_000 } },
      }),
    }),
  )
  const j: any = await r.json().catch(() => ({}))
  if (!r.ok || !j.swapTransaction) throw new Error(`jupiter swap ${r.status}: ${j.error ?? 'no transaction'}`)
  return { swapTransaction: j.swapTransaction, lastValidBlockHeight: j.lastValidBlockHeight }
}
