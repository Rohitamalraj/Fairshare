// Backend client. The app never talks to CoinGecko or Jupiter directly (no keys in the APK).
// Dev: `adb reverse tcp:8787 tcp:8787` makes localhost reach the backend on the host PC.
export const API_BASE = process.env.EXPO_PUBLIC_API_BASE_URL ?? 'http://localhost:8787'

export type BrandHit = { brand: string; rwaId: string; ticker: string; tokens: number }

export type TokenStatus = 'BEST' | 'OK' | 'COSTLY' | 'TRAP' | 'NO_ROUTE' | 'QUOTE_UNAVAILABLE'
export type TokenRow = {
  issuer: string
  symbol: string
  mint: string
  coinId: string
  price: number | null
  priceAt: number | null
  impactPct: number | null
  route: string[]
  liquidityUsd: number | null
  poolCount: number
  driftPct: number | null
  dividendStyle: string
  status: TokenStatus
  /** A claim on private-company shares, not a listed stock. */
  preIpo?: boolean
}
export type Verdict = {
  rwaId: string
  brand: string
  ticker: string
  amountUsd: number
  marketStatus: 'OPEN' | 'PRE_POST' | 'CLOSED_OVERNIGHT' | 'WEEKEND' | 'HOLIDAY'
  reopensAt: string | null
  tokens: TokenRow[]
  verdict: { level: 'FAIR' | 'CAUTION' | 'AVOID'; text: string; recommendedMint: string | null; warnings: string[] }
  asOf: string
  stale: boolean
  attribution: string
}

// Session token from Sign-In With Solana, attached to every request. Set by the session provider.
let sessionToken: string | null = null
let onUnauthorized: (() => void) | null = null
export function setSessionToken(token: string | null, onExpired?: () => void) {
  sessionToken = token
  onUnauthorized = onExpired ?? null
}
const authHeaders = (): Record<string, string> => (sessionToken ? { authorization: `Bearer ${sessionToken}` } : {})

/** The server wants a signed-in wallet (no session, or it expired). */
export class SignInRequired extends Error {}
function fail(status: number, body: { error?: string }): never {
  if (status === 401) {
    onUnauthorized?.()
    throw new SignInRequired(body.error ?? 'Sign in with your wallet first.')
  }
  throw new Error(body.error ?? `Server error ${status}`)
}

async function get<T>(path: string): Promise<T> {
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), 60_000)
  try {
    const r = await fetch(API_BASE + path, { signal: ctrl.signal, headers: authHeaders() })
    const body = await r.json().catch(() => ({}))
    if (!r.ok) fail(r.status, body)
    return body as T
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw new Error('The server took too long. Try again.')
    throw e
  } finally {
    clearTimeout(timer)
  }
}

export type SnapResult = {
  candidates: (BrandHit & { detected: string; confidence: number })[]
  unmatched: string[]
}

/** Upload a JPEG as base64 JSON (Expo's fetch does not support RN-style { uri } multipart parts). */
async function snap(base64Jpeg: string, mode: 'product' | 'receipt'): Promise<SnapResult> {
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), 55_000)
  try {
    const r = await fetch(`${API_BASE}/snap?mode=${mode}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ imageBase64: base64Jpeg, mimeType: 'image/jpeg' }),
      signal: ctrl.signal,
    })
    const body = await r.json().catch(() => ({}))
    if (!r.ok) throw new Error(body.error ?? `Server error ${r.status}`)
    return body as SnapResult
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw new Error('Recognition took too long. Try again.')
    throw e
  } finally {
    clearTimeout(timer)
  }
}

export type PreparedBuy = {
  swapTransaction: string // base64, unsigned
  lastValidBlockHeight: number
  brand: string
  symbol: string
  issuer: string
  amountUsd: number
  outAmountUi: number
  pricePerToken: number | null
  priceImpactPct: number
  slippageBps: number
  route: string[]
}
export type OrderStatus = { status: 'PENDING' | 'CONFIRMED' | 'FAILED'; error?: string; qty?: number | null; usd?: number }

export type PreparedSell = {
  side: 'sell'
  swapTransaction: string // base64, unsigned
  lastValidBlockHeight: number
  rwaId: string
  brand: string
  symbol: string
  issuer: string
  mint: string
  qtyUi: number
  heldUi: number
  amountUsd: number // USDC you receive, from the live quote
  pricePerToken: number | null
  priceImpactPct: number
  slippageBps: number
  route: string[]
}

export type Holding = {
  rwaId: string
  brand: string
  ticker: string | null
  symbol: string
  issuer: string
  mint: string
  logo: string | null
  qty: number
  price: number | null
  change24hPct: number | null
  value: number | null
  cost: number | null
  pnl: number | null
  pnlPct: number | null
  costCoverage: 'full' | 'partial' | 'none'
}
export type Activity = { rwaId: string; symbol: string; side: 'buy' | 'sell'; usd: number; qty: number | null; price: number | null; txSig: string; status: string; at: number }
export type Portfolio = {
  wallet: string
  totals: { value: number; cost: number; pnl: number; pnlPct: number | null; realized: number; change24hUsd: number }
  cash: { usdc: number; sol: number }
  holdings: Holding[]
  activity: Activity[]
  asOf: string
}

export type SipStatus = 'BOUGHT' | 'BUY_NOW' | 'WAIT' | 'MISSED' | 'NEXT_WEEK'
export type SipItem = {
  rwaId: string
  brand: string
  weeklyUsd: number
  boughtThisWeekUsd: number
  status: SipStatus
  level: Verdict['verdict']['level'] | null
  verdictText: string | null
  symbol: string | null
}
export type Basket = {
  wallet: string
  schedule: { buyDow: number; buyTimeUtc: string; cycleStart: string; nextBuyAt: string; windowHours: number }
  weeklyTotalUsd: number
  items: SipItem[]
  attribution: string
}
export type History = {
  holdings: { rwaId: string; symbol: string; issuer: string; mint: string; usdIn: number; qty: number | null; buys: number }[]
  recent: { rwaId: string; symbol: string; usdIn: number; qty: number | null; execPrice: number | null; txSig: string; status: string; at: number }[]
}

export type MarketBrand = {
  rwaId: string
  brand: string
  ticker: string
  logo: string | null
  price: number | null
  change24hPct: number | null
  spark: number[]
  tokens: number
}
export type Market = { brands: MarketBrand[]; tokenLogos: Record<string, string>; marketStatus: Verdict['marketStatus']; asOf: string; attribution: string }

export type ProofRow = { symbol: string; issuer: string; status: TokenStatus; impactPct: number | null; costUsd: number | null }
export type BrandProof = {
  rwaId: string
  brand: string
  ticker: string
  amounts: {
    amountUsd: number
    tokens: ProofRow[]
    best: ProofRow | null
    runnerUp: ProofRow | null
    savedVsRunnerUpUsd: number | null
    traps: ProofRow[]
    noMarket: number
  }[]
  asOf: string
}
export type MarketProof = {
  amountUsd: number
  asOf: string
  brands: {
    rwaId: string
    brand: string
    tokens: number
    best: string | null
    traps: number
    trapLossUsd: number | null
    runnerUp: string | null
    savedVsRunnerUpUsd: number | null
    noMarket: number
  }[]
  totals: {
    brands: number
    tokens: number
    buyableBrands: number
    traps: number
    brandsWithTraps: number
    avgTrapLossUsd: number
    noMarket: number
    avgSavedVsRunnerUpUsd: number
    brandsWithRunnerUp: number
  }
}

async function post<T>(path: string, body: unknown, method = 'POST'): Promise<T> {
  const r = await fetch(API_BASE + path, {
    method,
    headers: { 'content-type': 'application/json', ...authHeaders() },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(45_000),
  })
  const j = await r.json().catch(() => ({}))
  if (!r.ok) fail(r.status, j)
  return j as T
}

export type SignInChallenge = { nonce: string; statement: string; issuedAt: string; expirationTime: string; domain?: string }

export const api = {
  authNonce: () => post<SignInChallenge>('/auth/nonce', {}),
  authVerify: (b: { address: string; signedMessage: string; signature: string }) => post<{ token: string; wallet: string; expiresAt: string }>('/auth/verify', b),
  signOut: () => post<{ ok: true }>('/auth/signout', {}),
  setSchedule: (buyDow: number, buyTimeUtc: string) => post<{ ok: true }>('/basket/schedule', { buyDow, buyTimeUtc }, 'PATCH'),
  prepareBuy: (wallet: string, mint: string, amountUsd: number) => post<PreparedBuy>('/orders/prepare-swap', { wallet, mint, amountUsd }),
  /** Polls a sent swap; with the buy details the server also records it in the Fair SIP history. */
  orderStatus: (o: { signature: string; wallet: string; mint: string; amountUsd: number; side?: 'buy' | 'sell' }) => post<OrderStatus>('/orders/confirm', o),
  prepareSell: (wallet: string, mint: string, fraction: number) => post<PreparedSell>('/orders/prepare-sell', { wallet, mint, fraction }),
  portfolio: (wallet: string) => get<Portfolio>(`/portfolio?wallet=${encodeURIComponent(wallet)}`),
  basket: (wallet: string) => get<Basket>(`/basket?wallet=${encodeURIComponent(wallet)}`),
  addToSip: (wallet: string, rwaId: string, weeklyUsd: number) => post<{ ok: true }>('/basket', { wallet, rwaId, weeklyUsd }),
  removeFromSip: (wallet: string, rwaId: string) => post<{ ok: true }>('/basket', { wallet, rwaId }, 'DELETE'),
  market: () => get<Market>('/market'),
  registerPush: (wallet: string, token: string) => post<{ ok: true; enabled: boolean }>('/push/register', { wallet, token }),
  testPush: (wallet: string) => post<{ ok: true }>('/push/test', { wallet }),
  marketProof: () => get<MarketProof | { computing: true }>('/proof'),
  brandProof: (rwaId: string) => get<BrandProof>(`/proof/${encodeURIComponent(rwaId)}`),
  history: (wallet: string) => get<History>(`/history?wallet=${encodeURIComponent(wallet)}`),
  snap,
  searchBrands: (q: string) => get<BrandHit[]>(`/brands/search?q=${encodeURIComponent(q)}`),
  verdict: (rwaId: string, amountUsd: number) => get<Verdict>(`/verdict/${encodeURIComponent(rwaId)}?amountUsd=${amountUsd}`),
}
