// Market overview for the app: one CoinGecko /coins/markets call returns every token's logo, price, 24 h change
// and 7-day sparkline. Each brand shows its most liquid token's data (by market cap).
import { cg } from './coingecko.js'
import { brands } from './fairEngine.js'
import { marketStatus } from './marketHours.js'

type Coin = {
  id: string
  image?: string
  current_price?: number | null
  price_change_percentage_24h?: number | null
  market_cap?: number | null
  total_volume?: number | null
  sparkline_in_7d?: { price?: number[] }
}

export type MarketBrand = {
  rwaId: string
  brand: string
  ticker: string
  logo: string | null
  price: number | null
  change24hPct: number | null
  spark: number[] // ~42 points over 7 days
  tokens: number
}

const downsample = (xs: number[], n: number) => (xs.length <= n ? xs : Array.from({ length: n }, (_, i) => xs[Math.round((i * (xs.length - 1)) / (n - 1))]))

export async function market(): Promise<{ brands: MarketBrand[]; marketStatus: string; asOf: string; attribution: string }> {
  const ids = [...new Set(brands.flatMap((b) => b.tokens.map((t) => t.coinId)))]
  const coins: Coin[] = []
  // /coins/markets accepts many ids per call; stay well under URL limits.
  for (let i = 0; i < ids.length; i += 100) {
    const { data } = await cg<Coin[]>(
      `/coins/markets?vs_currency=usd&ids=${ids.slice(i, i + 100).join(',')}&per_page=250&sparkline=true&price_change_percentage=24h`,
      300,
    )
    coins.push(...data)
  }
  const byId = new Map(coins.map((c) => [c.id, c]))

  const out: MarketBrand[] = brands.map((b) => {
    const cands = b.tokens.map((t) => byId.get(t.coinId)).filter((c): c is Coin => !!c)
    const main = [...cands].sort((x, y) => (y.market_cap ?? 0) - (x.market_cap ?? 0))[0]
    // Ondo's images are the clean brand mark on a soft circle; prefer them, then any other real image.
    const ok = (c?: Coin) => (c?.image && !/missing/.test(c.image) ? c.image : null)
    const ondo = b.tokens.find((t) => t.issuer === 'Ondo Finance')
    const logo = ok(ondo && byId.get(ondo.coinId)) ?? ok(main) ?? cands.map(ok).find(Boolean) ?? null
    return {
      rwaId: b.rwaId,
      brand: b.brand,
      ticker: b.ticker,
      logo: logo?.replace('/thumb/', '/large/').replace('/small/', '/large/') ?? null,
      price: main?.current_price ?? null,
      change24hPct: main?.price_change_percentage_24h ?? null,
      spark: downsample((main?.sparkline_in_7d?.price ?? []).filter((x) => Number.isFinite(x)), 42),
      tokens: b.tokens.length,
    }
  })
  return { brands: out, marketStatus: marketStatus(), asOf: new Date().toISOString(), attribution: 'Powered by Coingecko API' }
}

/** Logo per token coin id, for token cards on the verdict screen. */
export async function tokenLogos(): Promise<Record<string, string>> {
  const ids = [...new Set(brands.flatMap((b) => b.tokens.map((t) => t.coinId)))]
  const { data } = await cg<Coin[]>(`/coins/markets?vs_currency=usd&ids=${ids.join(',')}&per_page=250&sparkline=true&price_change_percentage=24h`, 300)
  return Object.fromEntries(data.filter((c) => c.image && !/missing/.test(c.image)).map((c) => [c.id, c.image!]))
}
