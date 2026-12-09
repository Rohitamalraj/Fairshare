// Fair-price engine v2 ("which token, how much"). See brief Â§13, revised after T4 (9 Dec 2026):
// weekend drift is direction-random, so timing is informational; the real cost difference is between issuers' tokens.
import { readFileSync } from 'node:fs'
import { ATTRIBUTION, cg } from './coingecko.js'
import { quoteBuy } from './jupiter.js'
import { lastSessionPrice, marketStatus, nextOpen } from './marketHours.js'

export type BrandToken = { issuer: string; symbol: string; coinId: string; solanaMint: string; decimals: number | null }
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
      status: impact == null ? (qr.reason === 'UNAVAILABLE' ? 'QUOTE_UNAVAILABLE' : 'NO_ROUTE') : impact >= cfg.trapImpactPct ? 'TRAP' : impact > cfg.maxImpactPct ? 'COSTLY' : 'OK',
    }
  }))

  const buyable = rows.filter((r) => r.status === 'OK' || r.status === 'COSTLY')
    .sort((a, b) => a.impactPct! - b.impactPct! || (b.liquidityUsd ?? 0) - (a.liquidityUsd ?? 0))
  const best = buyable[0]
  if (best) best.status = 'BEST'
  const traps = rows.filter((r) => r.status === 'TRAP')
  const fmt = (x: number) => `${x >= 0 ? '+' : ''}${x.toFixed(2)}%`

  let level: 'FAIR' | 'CAUTION' | 'AVOID'
  let text: string
  if (!best) {
    level = 'AVOID'
    text = `No ${brand.brand} token can be bought for $${amountUsd} at a reasonable cost right now.`
  } else if (best.impactPct! > cfg.maxImpactPct) {
    level = 'CAUTION'
    text = `Cheapest option ${best.symbol} still costs ${best.impactPct!.toFixed(2)}% in price impact for $${amountUsd}. Try a smaller amount.`
  } else if (best.driftPct != null && Math.abs(best.driftPct) >= cfg.driftInfoPct) {
    level = 'CAUTION'
    text = `${best.symbol} is ${fmt(best.driftPct)} vs the last market-hours price. Markets are closed; this may reflect news.`
  } else {
    level = 'FAIR'
    text = `Buy ${best.symbol} (${best.issuer}): ${best.impactPct!.toFixed(2)}% price impact for $${amountUsd}.`
  }
  const warnings = traps.map((t) => `Avoid ${t.symbol} (${t.issuer}): buying $${amountUsd} loses ~${Math.min(t.impactPct!, 99.9).toFixed(1)}% to price impact.`)

  for (const u of rows.filter((r) => r.status === 'QUOTE_UNAVAILABLE'))
    warnings.push(`Couldn't get a live quote for ${u.symbol} (${u.issuer}) right now; it may still be buyable. Pull to refresh.`)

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

export function searchBrands(q: string) {
  const s = q.trim().toLowerCase()
  if (!s) return []
  return brands
    .filter((b) => b.aliases.some((a) => a.includes(s) || s.includes(a)))
    .map((b) => ({ brand: b.brand, rwaId: b.rwaId, ticker: b.ticker, tokens: b.tokens.length }))
}
