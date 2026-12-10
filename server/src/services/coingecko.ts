// CoinGecko Pro client: TTL cache + in-flight dedupe + simple token-bucket limiter.
const BASE = process.env.COINGECKO_BASE_URL ?? 'https://pro-api.coingecko.com/api/v3'
const KEY = process.env.COINGECKO_API_KEY ?? ''

const cache = new Map<string, { at: number; data: unknown }>()
const inflight = new Map<string, Promise<unknown>>()

// ~400 calls/min ceiling, well under the Analyst limit
let tokens = 40
setInterval(() => { tokens = Math.min(40, tokens + 7) }, 1000).unref()
async function take() { while (tokens <= 0) await new Promise((r) => setTimeout(r, 100)); tokens-- }

export class UpstreamError extends Error {}

export async function cg<T = any>(path: string, ttlSec: number): Promise<{ data: T; asOf: number; stale: boolean }> {
  const hit = cache.get(path)
  if (hit && Date.now() - hit.at < ttlSec * 1000) return { data: hit.data as T, asOf: hit.at, stale: false }
  if (inflight.has(path)) { await inflight.get(path); const c = cache.get(path)!; return { data: c.data as T, asOf: c.at, stale: false } }

  const p = (async () => {
    await take()
    const r = await fetch(BASE + path, { headers: { 'x-cg-pro-api-key': KEY, accept: 'application/json' } })
    if (!r.ok) throw new UpstreamError(`coingecko ${r.status}`)
    const data = await r.json()
    cache.set(path, { at: Date.now(), data })
    return data
  })()
  inflight.set(path, p)
  try {
    await p
    const c = cache.get(path)!
    return { data: c.data as T, asOf: c.at, stale: false }
  } catch (e) {
    if (hit) return { data: hit.data as T, asOf: hit.at, stale: true } // stale-while-error
    throw e
  } finally { inflight.delete(path) }
}

export const ATTRIBUTION = 'Powered by Coingecko API'
