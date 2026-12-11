// Fair-price engine v2 ("which token, how much"). See brief section 13, revised after T4 (9 Dec 2026):
// weekend drift is direction-random, so timing is informational; the real cost difference is between issuers' tokens.
import { readFileSync } from 'node:fs'
import { ATTRIBUTION, cg } from './coingecko.js'
import { quoteBuy } from './jupiter.js'
import { lastSessionPrice, marketStatus, nextOpen } from './marketHours.js'

/** kind 'pre-ipo': a claim on private-company shares (via an SPV), not a listed stock. Never recommended over a listed share. */
export type BrandToken = { issuer: string; symbol: string; coinId: string; solanaMint: string; decimals: number | null; kind?: 'listed' | 'pre-ipo' }
export type Brand = { brand: string; ticker: string; rwaId: string; aliases: string[]; tokens: BrandToken[] }
export const brands: Brand[] = JSON.parse(readFileSync(new URL('../../data/brands.json', import.meta.url), 'utf8'))

export const DEFAULTS = { maxImpactPct: 0.5, trapImpactPct: 5, driftInfoPct: 3 }
const DIVIDEND_STYLE: Record<string, string> = {
  'Ondo Finance': 'reinvested (total return)',
  xStocks: 'adjusted via scaled UI multiplier',
}

export type TokenStatus = 'BEST' | 'OK' | 'COSTLY' | 'TRAP' | 'NO_ROUTE' | 'QUOTE_UNAVAILABLE'
export type TokenRow = {
  issuer: string; symbol: string; mint: string; coinId: string
  price: number | null; priceAt: number | null
  impactPct: number | null; route: string[]
  liquidityUsd: number | null; poolCount: number
  driftPct: number | null; dividendStyle: string; status: TokenStatus
  preIpo: boolean
}

async function pools(mint: string) {
  try {
    const { data } = await cg<any>(`/onchain/networks/solana/tokens/${mint}/pools`, 3600)
    const list: any[] = data.data ?? []
    return { liquidityUsd: list.reduce((s, p) => s + Number(p.attributes?.reserve_in_usd ?? 0), 0), poolCount: list.length }
  } catch { return { liquidityUsd: null, poolCount: 0 } }
}

async function reference(coinId: string) {
  try {
    const { data } = await cg<any>(`/coins/${coinId}/market_chart?vs_currency=usd&days=7`, 3600)
    return lastSessionPrice(data.prices ?? [])
  } catch { return null }
}

export async function verdict(rwaId: string, amountUsd: number, opts: Partial<typeof DEFAULTS> = {}) {
  const cfg = { ...DEFAULTS, ...opts }
  const brand = brands.find((b) => b.rwaId === rwaId)
  if (!brand) return null

  const ids = brand.tokens.map((t) => t.coinId).join(',')
  const priceRes = await cg<Record<string, { usd?: number; last_updated_at?: number }>>(
    `/simple/price?ids=${ids}&vs_currencies=usd&include_last_updated_at=true`, 60)
  const status = marketStatus()
  const marketClosed = status !== 'OPEN'

  const rows: TokenRow[] = await Promise.all(brand.tokens.map(async (t) => {
    const [qr, pl, ref] = await Promise.all([quoteBuy(t.solanaMint, amountUsd), pools(t.solanaMint), reference(t.coinId)])
    const q = qr.quote
    const p = priceRes.data[t.coinId]
    const price = p?.usd ?? null
    const impact = q ? q.priceImpactPct : null
    return {
      issuer: t.issuer, symbol: t.symbol, mint: t.solanaMint, coinId: t.coinId,
      price, priceAt: p?.last_updated_at ? p.last_updated_at * 1000 : null,
      impactPct: impact, route: q?.routeLabels ?? [],
      liquidityUsd: pl.liquidityUsd, poolCount: pl.poolCount,
      driftPct: marketClosed && price && ref ? (price / ref.price - 1) * 100 : null,
      dividendStyle: DIVIDEND_STYLE[t.issuer] ?? 'see issuer',
      status: tokenStatus(impact, qr.reason, cfg),
      preIpo: t.kind === 'pre-ipo',
    }
  }))

  const { level, text, best, warnings } = decide(rows, brand.brand, amountUsd, cfg)

  const open = marketClosed ? nextOpen() : null
  return {
    rwaId, brand: brand.brand, ticker: brand.ticker, amountUsd, marketStatus: status,
    reopensAt: open ? new Date(open).toISOString() : null,
    tokens: rows,
    verdict: { level, text, recommendedMint: best?.mint ?? null, warnings },
    asOf: new Date(priceRes.asOf).toISOString(), stale: priceRes.stale,
    attribution: ATTRIBUTION,
  }
}


type Cfg = typeof DEFAULTS
type Status = 'OK' | 'COSTLY' | 'TRAP' | 'NO_ROUTE' | 'QUOTE_UNAVAILABLE' | 'BEST'

/** One token's status from its quote: trap and costly thresholds are price impact for this amount. */
export function tokenStatus(impact: number | null, reason: string, cfg: Cfg): Status {
  if (impact == null) return reason === 'UNAVAILABLE' ? 'QUOTE_UNAVAILABLE' : 'NO_ROUTE'
  return impact >= cfg.trapImpactPct ? 'TRAP' : impact > cfg.maxImpactPct ? 'COSTLY' : 'OK'
}

type Decidable = { symbol: string; issuer: string; mint: string; impactPct: number | null; liquidityUsd: number | null; driftPct: number | null; status: Status; preIpo?: boolean }

/**
 * The verdict, as pure logic: cheapest buyable token wins (ties → deeper liquidity) and is marked BEST.
 * FAIR when its impact is within maxImpactPct and the closed-market drift is small; CAUTION otherwise; AVOID if nothing is buyable.
 */
export function decide<R extends Decidable>(rows: R[], brandName: string, amountUsd: number, cfg: Cfg) {
  const buyable = rows.filter((r) => r.status === 'OK' || r.status === 'COSTLY')
    // A listed share always beats a pre-IPO claim; then cheapest, then deeper liquidity.
    .sort((a, b) => Number(!!a.preIpo) - Number(!!b.preIpo) || a.impactPct! - b.impactPct! || (b.liquidityUsd ?? 0) - (a.liquidityUsd ?? 0))
  const best = buyable[0]
  if (best) best.status = 'BEST'
  const traps = rows.filter((r) => r.status === 'TRAP')
  const fmt = (x: number) => `${x >= 0 ? '+' : ''}${x.toFixed(2)}%`

  let level: 'FAIR' | 'CAUTION' | 'AVOID'
  let text: string
  if (!best) {
    level = 'AVOID'
    text = `No ${brandName} token can be bought for $${amountUsd} at a reasonable cost right now.`
  } else if (best.impactPct! > cfg.maxImpactPct) {
    level = 'CAUTION'
    text = `Cheapest option ${best.symbol} still costs ${best.impactPct!.toFixed(2)}% in price impact for $${amountUsd}. Try a smaller amount.`
  } else if (best.driftPct != null && Math.abs(best.driftPct) >= cfg.driftInfoPct) {
    level = 'CAUTION'
    text = `${best.symbol} is ${fmt(best.driftPct)} vs the last market-hours price. Markets are closed; this may reflect news.`
  } else if (best.preIpo) {
    level = 'CAUTION'
    text = `Only pre-IPO tokens exist for ${brandName}. ${best.symbol} (${best.issuer}) is the cheapest at ${best.impactPct!.toFixed(2)}% price impact for $${amountUsd}, but it is a higher-risk claim on private shares.`
  } else {
    level = 'FAIR'
    text = `Buy ${best.symbol} (${best.issuer}): ${best.impactPct!.toFixed(2)}% price impact for $${amountUsd}.`
  }
  const warnings = traps.map((t) => `Avoid ${t.symbol} (${t.issuer}): buying $${amountUsd} loses ~${Math.min(t.impactPct!, 99.9).toFixed(1)}% to price impact.`)
  if (rows.some((r) => r.preIpo))
    warnings.push(`Pre-IPO tokens (${[...new Set(rows.filter((r) => r.preIpo).map((r) => r.issuer))].join(', ')}) are claims on private-company shares held by a special vehicle, not listed stock. They can be hard to sell and may be worth nothing if the company never lists.`)
  for (const u of rows.filter((r) => r.status === 'QUOTE_UNAVAILABLE'))
    warnings.push(`Couldn't get a live quote for ${u.symbol} (${u.issuer}) right now; it may still be buyable. Pull to refresh.`)
  return { level, text, best, warnings }
}
const norm = (s: string) => s.toLowerCase().replace(/[’']/g, "'").replace(/[^a-z0-9&' ]+/g, ' ').replace(/\s+/g, ' ').trim()
const hasWord = (text: string, word: string) => ` ${text} `.includes(` ${word} `)

/** How well a query matches a brand: 3 exact alias, 2 alias starts with query (typing), 1 alias appears as whole words in query. */
function matchScore(b: Brand, q: string) {
  let best = 0
  for (const raw of b.aliases) {
    const a = norm(raw)
    if (a === q) return 3
    if (q.length >= 2 && a.startsWith(q)) best = Math.max(best, 2)
    else if (a.length >= 3 && hasWord(q, a)) best = Math.max(best, 1) // e.g. "coca cola bottle" → coca cola; ignores 1–2 letter tickers
  }
  return best
}

const brandHit = (b: Brand) => ({ brand: b.brand, rwaId: b.rwaId, ticker: b.ticker, tokens: b.tokens.length })

export function searchBrands(q: string) {
  const s = norm(q)
  if (!s) return []
  return brands
    .map((b) => ({ b, score: matchScore(b, s) }))
    .filter((x) => x.score > 0)
    .sort((x, y) => y.score - x.score)
    .map((x) => brandHit(x.b))
}

/** Best brand for a name the vision model returned (exact or whole-word alias only; no prefix guessing). */
export function matchBrand(name: string) {
  const s = norm(name)
  let best: { b: Brand; score: number } | null = null
  for (const b of brands) {
    const score = matchScore(b, s)
    if (score === 3 || score === 1) if (!best || score > best.score) best = { b, score }
  }
  return best ? brandHit(best.b) : null
}
