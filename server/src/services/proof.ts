// "Saved by Fairshare": what picking the wrong tokenized version would cost, from live Jupiter quotes.
// Cost = price impact × amount, i.e. value lost on the swap versus the pool's current price. Token-to-token price
// premiums and network fees are excluded, so the numbers understate rather than overstate. No invented savings.
import { brands, verdict } from './fairEngine.js'

const AMOUNTS = [5, 50, 500]
const BRAND_TTL_MS = 10 * 60_000
const MARKET_TTL_MS = 30 * 60_000
const MARKET_AMOUNT = 50

type Row = { symbol: string; issuer: string; status: string; impactPct: number | null; costUsd: number | null }
type AmountProof = {
  amountUsd: number
  tokens: Row[]
  best: Row | null
  worstBuyable: Row | null // most expensive token that can still be bought (traps included)
  savedUsd: number | null // worstBuyable.cost − best.cost
  runnerUp: Row | null // cheapest non-trap token other than the pick
  savedVsRunnerUpUsd: number | null // the everyday saving: runnerUp.cost − best.cost
  traps: Row[]
  noMarket: number
}

async function atAmount(rwaId: string, amountUsd: number): Promise<AmountProof | null> {
  const v = await verdict(rwaId, amountUsd)
  if (!v) return null
  const tokens: Row[] = v.tokens.map((t) => ({
    symbol: t.symbol,
    issuer: t.issuer,
    status: t.status,
    impactPct: t.impactPct,
    // A 100% impact means you get (almost) nothing back: cap the loss at the amount spent.
    costUsd: t.impactPct == null ? null : Math.min(amountUsd, (t.impactPct / 100) * amountUsd),
  }))
  const best = tokens.find((t) => t.status === 'BEST') ?? null
  const priced = tokens.filter((t) => t.costUsd != null).sort((a, b) => b.costUsd! - a.costUsd!)
  const worstBuyable = priced.length > 1 ? priced[0] : null
  const runnerUp = priced.filter((t) => t !== best && t.status !== 'TRAP').at(-1) ?? null
  return {
    amountUsd,
    tokens,
    best,
    worstBuyable,
    savedUsd: best && worstBuyable && worstBuyable !== best ? worstBuyable.costUsd! - best.costUsd! : null,
    runnerUp,
    savedVsRunnerUpUsd: best && runnerUp ? Math.max(0, runnerUp.costUsd! - best.costUsd!) : null,
    traps: tokens.filter((t) => t.status === 'TRAP'),
    noMarket: tokens.filter((t) => t.status === 'NO_ROUTE').length,
  }
}

const brandCache = new Map<string, { at: number; value: unknown }>()

export async function brandProof(rwaId: string) {
  const hit = brandCache.get(rwaId)
  if (hit && Date.now() - hit.at < BRAND_TTL_MS) return hit.value
  const b = brands.find((x) => x.rwaId === rwaId)
  if (!b) return null
  const amounts = []
  for (const a of AMOUNTS) amounts.push(await atAmount(rwaId, a)) // serial: Jupiter quotes are queued anyway
  const value = { rwaId, brand: b.brand, ticker: b.ticker, amounts: amounts.filter(Boolean), asOf: new Date().toISOString(), attribution: 'Powered by Coingecko API' }
  brandCache.set(rwaId, { at: Date.now(), value })
  return value
}

// Market-wide summary at $50 across every brand: computed in the background (about a minute) and cached.
type MarketProof = {
  amountUsd: number
  asOf: string
  brands: {
    rwaId: string; brand: string; tokens: number
    best: string | null; bestCostUsd: number | null
    worst: string | null; savedUsd: number | null
    runnerUp: string | null; savedVsRunnerUpUsd: number | null
    traps: number; trapLossUsd: number | null // average loss on a trap token at this amount
    noMarket: number
  }[]
  totals: {
    brands: number; tokens: number; buyableBrands: number
    traps: number; brandsWithTraps: number; avgTrapLossUsd: number
    noMarket: number; avgSavedVsRunnerUpUsd: number; brandsWithRunnerUp: number
  }
  attribution: string
}
let market: { at: number; value: MarketProof } | null = null
let computing: Promise<void> | null = null

async function computeMarket() {
  const rows: MarketProof['brands'] = []
  for (const b of brands) {
    try {
      const p = await atAmount(b.rwaId, MARKET_AMOUNT)
      if (!p) continue
      rows.push({
        rwaId: b.rwaId,
        brand: b.brand,
        tokens: p.tokens.length,
        best: p.best?.symbol ?? null,
        bestCostUsd: p.best?.costUsd ?? null,
        worst: p.worstBuyable?.symbol ?? null,
        savedUsd: p.savedUsd,
        runnerUp: p.runnerUp?.symbol ?? null,
        savedVsRunnerUpUsd: p.savedVsRunnerUpUsd,
        traps: p.traps.length,
        trapLossUsd: p.traps.length ? p.traps.reduce((s, t) => s + (t.costUsd ?? 0), 0) / p.traps.length : null,
        noMarket: p.noMarket,
      })
    } catch {
      // skip a brand whose data is unavailable; the summary says how many were checked
    }
  }
  const withTraps = rows.filter((r) => r.traps > 0)
  const withRunnerUp = rows.filter((r) => r.savedVsRunnerUpUsd != null)
  const avg = (xs: number[]) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : 0)
  market = {
    at: Date.now(),
    value: {
      amountUsd: MARKET_AMOUNT,
      asOf: new Date().toISOString(),
      brands: rows.sort((a, b) => b.traps - a.traps || (b.savedUsd ?? -1) - (a.savedUsd ?? -1)),
      totals: {
        brands: rows.length,
        tokens: rows.reduce((s, r) => s + r.tokens, 0),
        buyableBrands: rows.filter((r) => r.best).length,
        traps: rows.reduce((s, r) => s + r.traps, 0),
        brandsWithTraps: withTraps.length,
        avgTrapLossUsd: avg(withTraps.map((r) => r.trapLossUsd!)),
        noMarket: rows.reduce((s, r) => s + r.noMarket, 0),
        avgSavedVsRunnerUpUsd: avg(withRunnerUp.map((r) => r.savedVsRunnerUpUsd!)),
        brandsWithRunnerUp: withRunnerUp.length,
      },
      attribution: 'Powered by Coingecko API',
    },
  }
}

/** Returns the cached summary (refreshing it in the background when old), or { computing: true } on first run. */
export function marketProof(): MarketProof | { computing: true } {
  if ((!market || Date.now() - market.at > MARKET_TTL_MS) && !computing) {
    const started = Date.now()
    computing = computeMarket()
      .then(() => console.log(`proof: market summary in ${Math.round((Date.now() - started) / 1000)} s`))
      .catch((e) => console.error('proof failed:', (e as Error).message))
      .finally(() => (computing = null))
  }
  return market?.value ?? { computing: true }
}
