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

async function get<T>(path: string): Promise<T> {
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), 60_000)
  try {
    const r = await fetch(API_BASE + path, { signal: ctrl.signal })
    const body = await r.json().catch(() => ({}))
    if (!r.ok) throw new Error(body.error ?? `Server error ${r.status}`)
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
export type OrderStatus = { status: 'PENDING' | 'CONFIRMED' | 'FAILED'; error?: string }

async function post<T>(path: string, body: unknown): Promise<T> {
  const r = await fetch(API_BASE + path, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(45_000),
  })
  const j = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(j.error ?? `Server error ${r.status}`)
  return j as T
}

export const api = {
  prepareBuy: (wallet: string, mint: string, amountUsd: number) => post<PreparedBuy>('/orders/prepare-swap', { wallet, mint, amountUsd }),
  orderStatus: (signature: string) => post<OrderStatus>('/orders/confirm', { signature }),
  snap,
  searchBrands: (q: string) => get<BrandHit[]>(`/brands/search?q=${encodeURIComponent(q)}`),
  verdict: (rwaId: string, amountUsd: number) => get<Verdict>(`/verdict/${encodeURIComponent(rwaId)}?amountUsd=${amountUsd}`),
}
