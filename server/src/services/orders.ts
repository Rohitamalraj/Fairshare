// Buy flow: the server prepares an unsigned Jupiter swap (USDC → tokenized stock); the app signs and sends it
// with Mobile Wallet Adapter, then asks /orders/confirm for the outcome. The server never sees a private key.
import { brands, DEFAULTS } from './fairEngine.js'
import { buildSwap, quoteBuy, quoteSell, USDC } from './jupiter.js'
import { db } from '../db.js'
import { sendOnce } from './push.js'

const RPC = process.env.SOLANA_RPC_URL?.trim() || 'https://api.mainnet-beta.solana.com'
export const BUY_LIMITS = { minUsd: 1, maxUsd: 1_000 }
// Swap fee plus rent for a new token account (Token-2022 accounts are larger), with headroom.
const MIN_SOL_LAMPORTS = 3_000_000

export class OrderError extends Error {
  constructor(message: string, public status: 400 | 404 | 409 | 502 = 400) {
    super(message)
  }
}

async function rpc<T>(method: string, params: unknown[]): Promise<T> {
  const r = await fetch(RPC, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
    signal: AbortSignal.timeout(15_000),
  })
  const j: any = await r.json().catch(() => ({}))
  if (!r.ok || j.error) throw new OrderError(`Solana RPC unavailable (${j.error?.message ?? r.status})`, 502)
  return j.result as T
}

const isAddress = (s: unknown): s is string => typeof s === 'string' && /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(s)

function findToken(mint: string) {
  for (const b of brands) for (const t of b.tokens) if (t.solanaMint === mint) return { brand: b, token: t }
  return null
}

const decimalsCache = new Map<string, number>()
async function mintDecimals(mint: string, known: number | null): Promise<number> {
  if (known != null) return known
  const hit = decimalsCache.get(mint)
  if (hit != null) return hit
  const info: any = await rpc('getAccountInfo', [mint, { encoding: 'jsonParsed' }])
  const d = info?.value?.data?.parsed?.info?.decimals
  if (typeof d !== 'number') throw new OrderError('could not read token decimals', 502)
  decimalsCache.set(mint, d)
  return d
}

async function balances(wallet: string) {
  const [sol, usdc] = await Promise.all([
    rpc<{ value: number }>('getBalance', [wallet]),
    rpc<{ value: any[] }>('getTokenAccountsByOwner', [wallet, { mint: USDC }, { encoding: 'jsonParsed' }]),
  ])
  const usdcUi = usdc.value.reduce((s, a) => s + Number(a.account?.data?.parsed?.info?.tokenAmount?.uiAmount ?? 0), 0)
  return { lamports: sol.value, usdc: usdcUi }
}

const TOKEN_PROGRAMS = ['TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA', 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb']

// Token-2022 "scaled UI amount": issuers such as xStocks pay dividends by raising a multiplier instead of minting.
// The RPC reports raw/10^decimals, so share counts must be multiplied to match what wallets and explorers show.
const multCache = new Map<string, { m: number; at: number }>()
export async function uiMultiplier(mint: string): Promise<number> {
  const hit = multCache.get(mint)
  if (hit && Date.now() - hit.at < 10 * 60_000) return hit.m
  let m = 1
  try {
    const info: any = await rpc('getAccountInfo', [mint, { encoding: 'jsonParsed' }])
    const ext = (info?.value?.data?.parsed?.info?.extensions ?? []).find((e: any) => e.extension === 'scaledUiAmountConfig')?.state
    if (ext) {
      const switched = Date.now() / 1000 >= Number(ext.newMultiplierEffectiveTimestamp ?? Infinity)
      const v = Number(switched ? ext.newMultiplier : ext.multiplier)
      if (v > 0 && Number.isFinite(v)) m = v
    }
  } catch {
    return hit?.m ?? 1 // RPC hiccup: keep the last known value rather than caching a wrong 1
  }
  multCache.set(mint, { m, at: Date.now() })
  return m
}

/** Every token the wallet holds (both token programs), keyed by mint, with the exact raw amount. */
export async function tokenAccounts(wallet: string): Promise<Map<string, { raw: bigint; ui: number; decimals: number }>> {
  const lists = await Promise.all(
    TOKEN_PROGRAMS.map((programId) => rpc<{ value: any[] }>('getTokenAccountsByOwner', [wallet, { programId }, { encoding: 'jsonParsed' }])),
  )
  const out = new Map<string, { raw: bigint; ui: number; decimals: number }>()
  for (const a of lists.flatMap((l) => l.value)) {
    const info = a.account?.data?.parsed?.info
    const amt = info?.tokenAmount
    if (!info?.mint || !amt) continue
    const prev = out.get(info.mint)
    const raw = BigInt(amt.amount ?? '0') + (prev?.raw ?? 0n)
    out.set(info.mint, { raw, ui: Number(raw) / 10 ** amt.decimals, decimals: amt.decimals })
  }
  // Only Fairshare's stock tokens get the multiplier (one cached mint read each); other tokens stay as reported.
  await Promise.all([...out].filter(([m]) => findToken(m)).map(async ([m, v]) => { v.ui *= await uiMultiplier(m) }))
  return out
}

export async function solBalance(wallet: string) {
  return (await rpc<{ value: number }>('getBalance', [wallet])).value
}

const SELL_MIN_SOL_LAMPORTS = 2_500_000 // fee, plus rent if the wallet has no USDC account yet
const SELL_MIN_USD = 0.5

/** Sell `fraction` (0–1] of the wallet's balance of `mint` for USDC. Same fair-price guard as buying. */
export async function prepareSell(input: { wallet?: unknown; mint?: unknown; fraction?: unknown }) {
  const { wallet, mint } = input
  const fraction = Number(input.fraction)
  if (!isAddress(wallet)) throw new OrderError('wallet must be a Solana address')
  if (!isAddress(mint)) throw new OrderError('mint must be a Solana address')
  if (!(fraction > 0 && fraction <= 1)) throw new OrderError('fraction must be between 0 and 1')
  const found = findToken(mint)
  if (!found) throw new OrderError('this token is not in the Fairshare list', 404)

  const [held, lamports] = await Promise.all([tokenAccounts(wallet), solBalance(wallet)])
  const h = held.get(mint)
  if (!h || h.raw === 0n) throw new OrderError(`You don't hold any ${found.token.symbol}.`, 409)
  if (lamports < SELL_MIN_SOL_LAMPORTS)
    throw new OrderError(`You need about ${(SELL_MIN_SOL_LAMPORTS / 1e9).toFixed(4)} SOL for network fees.`, 409)

  // Selling everything uses the exact raw balance so no dust is left behind.
  const raw = fraction === 1 ? h.raw : (h.raw * BigInt(Math.round(fraction * 1_000_000))) / 1_000_000n
  if (raw <= 0n) throw new OrderError('That amount is too small to sell.')
  const q = await quoteSell(mint, raw)
  if (!q.quote) throw new OrderError(q.reason === 'NO_ROUTE' ? 'No market for this token right now.' : 'Jupiter is busy, try again.', 502)
  const usdOut = Number(q.quote.outAmount) / 1e6
  if (usdOut < SELL_MIN_USD) throw new OrderError(`This sale would return under $${SELL_MIN_USD.toFixed(2)}. Sell a larger share.`)
  if (q.quote.priceImpactPct > DEFAULTS.trapImpactPct)
    throw new OrderError(`Price impact is ${q.quote.priceImpactPct.toFixed(1)}%. Sell a smaller share, or wait for the US market to open.`, 409)

  const qtyUi = (Number(raw) / 10 ** h.decimals) * (await uiMultiplier(mint))
  const tx = await buildSwap(q.quote.raw, wallet)
  return {
    side: 'sell' as const,
    swapTransaction: tx.swapTransaction,
    lastValidBlockHeight: tx.lastValidBlockHeight,
    rwaId: found.brand.rwaId,
    brand: found.brand.brand,
    symbol: found.token.symbol,
    issuer: found.token.issuer,
    mint,
    qtyUi,
    heldUi: h.ui,
    amountUsd: usdOut,
    pricePerToken: qtyUi > 0 ? usdOut / qtyUi : null,
    priceImpactPct: q.quote.priceImpactPct,
    slippageBps: 50,
    route: q.quote.routeLabels,
  }
}

export async function prepareSwap(input: { wallet?: unknown; mint?: unknown; amountUsd?: unknown }) {
  const { wallet, mint } = input
  const amountUsd = Number(input.amountUsd)
  if (!isAddress(wallet)) throw new OrderError('wallet must be a Solana address')
  if (!isAddress(mint)) throw new OrderError('mint must be a Solana address')
  if (!(amountUsd >= BUY_LIMITS.minUsd && amountUsd <= BUY_LIMITS.maxUsd))
    throw new OrderError(`amount must be $${BUY_LIMITS.minUsd}–$${BUY_LIMITS.maxUsd}`)
  const found = findToken(mint)
  if (!found) throw new OrderError('this token is not in the Fairshare list', 404)

  const bal = await balances(wallet)
  if (bal.usdc + 1e-9 < amountUsd)
    throw new OrderError(`You have $${bal.usdc.toFixed(2)} USDC; this buy needs $${amountUsd.toFixed(2)}.`, 409)
  if (bal.lamports < MIN_SOL_LAMPORTS)
    throw new OrderError(`You need about ${(MIN_SOL_LAMPORTS / 1e9).toFixed(3)} SOL for network fees.`, 409)

  const q = await quoteBuy(mint, amountUsd, { fresh: true })
  if (!q.quote) throw new OrderError(q.reason === 'NO_ROUTE' ? 'No market for this token right now.' : 'Jupiter is busy, try again.', 502)
  if (q.quote.priceImpactPct > DEFAULTS.trapImpactPct)
    throw new OrderError(`Price impact is ${q.quote.priceImpactPct.toFixed(1)}%. Fairshare blocks buys above ${DEFAULTS.trapImpactPct}%.`, 409)

  const decimals = await mintDecimals(mint, found.token.decimals)
  const outUi = (Number(q.quote.outAmount) / 10 ** decimals) * (await uiMultiplier(mint))
  const tx = await buildSwap(q.quote.raw, wallet)
  return {
    side: 'buy' as const,
    swapTransaction: tx.swapTransaction,
    lastValidBlockHeight: tx.lastValidBlockHeight,
    rwaId: found.brand.rwaId,
    mint,
    brand: found.brand.brand,
    symbol: found.token.symbol,
    issuer: found.token.issuer,
    amountUsd,
    outAmountUi: outUi,
    pricePerToken: outUi > 0 ? amountUsd / outUi : null,
    priceImpactPct: q.quote.priceImpactPct,
    slippageBps: 50,
    route: q.quote.routeLabels,
  }
}

/** The wallet's real balance changes in a confirmed transaction (not trusted from the app). */
async function balanceDelta(sig: string, wallet: string, mint: string): Promise<{ token: number; usdc: number } | null> {
  const tx: any = await rpc('getTransaction', [sig, { encoding: 'jsonParsed', maxSupportedTransactionVersion: 0, commitment: 'confirmed' }])
  if (!tx?.meta) return null
  const sum = (list: any[], m: string) =>
    (list ?? [])
      .filter((b) => b.owner === wallet && b.mint === m)
      .reduce((s, b) => s + Number(b.uiTokenAmount?.uiAmountString ?? b.uiTokenAmount?.uiAmount ?? 0), 0)
  const d = (m: string) => sum(tx.meta.postTokenBalances, m) - sum(tx.meta.preTokenBalances, m)
  return { token: d(mint) * (await uiMultiplier(mint)), usdc: d(USDC) }
}

/**
 * Status of a sent swap. With wallet + mint + amountUsd (+ side) the trade is recorded for history and portfolio:
 * pending on first sight, then confirmed with the real token and USDC amounts from chain, or failed.
 */
export async function confirmOrder(input: { signature?: unknown; wallet?: unknown; mint?: unknown; amountUsd?: unknown; side?: unknown }) {
  const sig = input.signature
  if (typeof sig !== 'string' || !/^[1-9A-HJ-NP-Za-km-z]{64,90}$/.test(sig)) throw new OrderError('signature is not valid')
  const side = input.side === 'sell' ? 'sell' : 'buy'
  const amountUsd = Number(input.amountUsd)
  const found = isAddress(input.mint) ? findToken(input.mint) : null
  const record =
    isAddress(input.wallet) && found && amountUsd > 0 && amountUsd <= BUY_LIMITS.maxUsd * 10
      ? { wallet: input.wallet, mint: input.mint as string, found }
      : null
  if (record)
    db.prepare(
      `INSERT OR IGNORE INTO buys (wallet, rwa_id, mint, issuer, symbol, usd_in, side, status, tx_sig, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?)`,
    ).run(record.wallet, record.found.brand.rwaId, record.mint, record.found.token.issuer, record.found.token.symbol, amountUsd, side, sig, Date.now())

  const res = await rpc<{ value: any[] }>('getSignatureStatuses', [[sig], { searchTransactionHistory: true }])
  const st = res.value[0]
  if (!st) return { status: 'PENDING' as const }
  if (st.err) {
    db.prepare("UPDATE buys SET status = 'failed' WHERE tx_sig = ?").run(sig)
    return { status: 'FAILED' as const, error: JSON.stringify(st.err) }
  }
  if (st.confirmationStatus !== 'confirmed' && st.confirmationStatus !== 'finalized') return { status: 'PENDING' as const }

  let qty: number | null = null
  let usd = amountUsd
  if (record) {
    const d = await balanceDelta(sig, record.wallet, record.mint).catch(() => null)
    // buy: tokens in, USDC out. sell: tokens out, USDC in. Fall back to the quoted USD if the tx can't be read.
    const q = d ? (side === 'buy' ? d.token : -d.token) : 0
    const u = d ? (side === 'buy' ? -d.usdc : d.usdc) : 0
    qty = q > 0 ? q : null
    if (u > 0) usd = u
    db.prepare("UPDATE buys SET status = 'confirmed', qty_ui = ?, usd_in = ?, exec_price = ? WHERE tx_sig = ? AND status != 'confirmed'").run(
      qty,
      usd,
      qty ? usd / qty : null,
      sig,
    )
    // Receipt push (once per transaction); fire-and-forget so confirmation never waits on Firebase.
    const sym = record.found.token.symbol
    void sendOnce(record.wallet, side === 'buy' ? 'bought' : 'sold', sig, {
      title: `${side === 'buy' ? 'Bought' : 'Sold'} ${qty ? `${qty.toPrecision(4)} ` : ''}${sym}`,
      body:
        side === 'buy'
          ? `$${usd.toFixed(2)} of ${record.found.brand.brand} at a fair price. Signed on your phone.`
          : `You received $${usd.toFixed(2)} USDC for your ${record.found.brand.brand}.`,
      data: { rwaId: record.found.brand.rwaId },
    }).catch(() => {})
  }
  return { status: 'CONFIRMED' as const, qty, usd }
}
