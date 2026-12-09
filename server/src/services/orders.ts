// Buy flow: the server prepares an unsigned Jupiter swap (USDC → tokenized stock); the app signs and sends it
// with Mobile Wallet Adapter, then asks /orders/confirm for the outcome. The server never sees a private key.
import { brands, DEFAULTS } from './fairEngine.js'
import { buildSwap, quoteBuy, USDC } from './jupiter.js'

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
  const outUi = Number(q.quote.outAmount) / 10 ** decimals
  const tx = await buildSwap(q.quote.raw, wallet)
  return {
    swapTransaction: tx.swapTransaction,
    lastValidBlockHeight: tx.lastValidBlockHeight,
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

export async function confirmOrder(input: { signature?: unknown }) {
  const sig = input.signature
  if (typeof sig !== 'string' || !/^[1-9A-HJ-NP-Za-km-z]{64,90}$/.test(sig)) throw new OrderError('signature is not valid')
  const res = await rpc<{ value: any[] }>('getSignatureStatuses', [[sig], { searchTransactionHistory: true }])
  const st = res.value[0]
  if (!st) return { status: 'PENDING' as const }
  if (st.err) return { status: 'FAILED' as const, error: JSON.stringify(st.err) }
  if (st.confirmationStatus === 'confirmed' || st.confirmationStatus === 'finalized') return { status: 'CONFIRMED' as const }
  return { status: 'PENDING' as const }
}
