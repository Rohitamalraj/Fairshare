// Live portfolio: what the wallet actually holds on chain (not only what was bought here), priced by Coingecko,
// with cost basis and profit/loss from trades made through Fairshare (average-cost method).
import { db } from '../db.js'
import { cg } from './coingecko.js'
import { brands } from './fairEngine.js'
import { tokenLogos } from './market.js'
import { solBalance, tokenAccounts } from './orders.js'
import { USDC } from './jupiter.js'

type Trade = { mint: string; side: 'buy' | 'sell'; usd_in: number; qty_ui: number | null; created_at: number }

/** Replays confirmed trades per mint: average cost of what is still tracked, plus realised P/L from sells. */
export function costBasis(trades: Trade[]) {
  const out = new Map<string, { qty: number; cost: number; realized: number }>()
  for (const t of [...trades].sort((a, b) => a.created_at - b.created_at)) {
    if (!t.qty_ui || t.qty_ui <= 0) continue
    const p = out.get(t.mint) ?? { qty: 0, cost: 0, realized: 0 }
    if (t.side === 'buy') {
      p.qty += t.qty_ui
      p.cost += t.usd_in
    } else {
      const sold = Math.min(t.qty_ui, p.qty)
      const avg = p.qty > 0 ? p.cost / p.qty : 0
      p.realized += t.usd_in * (sold / t.qty_ui) - avg * sold
      p.cost -= avg * sold
      p.qty -= sold
    }
    out.set(t.mint, p)
  }
  return out
}

const byMint = new Map(brands.flatMap((b) => b.tokens.map((t) => [t.solanaMint, { brand: b, token: t }] as const)))

export async function getPortfolio(wallet: string) {
  const [held, lamports, logos] = await Promise.all([tokenAccounts(wallet), solBalance(wallet), tokenLogos().catch(() => ({}) as Record<string, string>)])
  const mine = [...held].filter(([mint, h]) => byMint.has(mint) && h.raw > 0n)
  const ids = [...new Set(mine.map(([mint]) => byMint.get(mint)!.token.coinId))]
  const prices = ids.length
    ? (await cg<Record<string, { usd?: number; usd_24h_change?: number }>>(`/simple/price?ids=${ids.join(',')}&vs_currencies=usd&include_24hr_change=true`, 60)).data
    : {}

  const trades = db
    .prepare("SELECT mint, side, usd_in, qty_ui, created_at FROM buys WHERE wallet = ? AND status = 'confirmed'")
    .all(wallet) as Trade[]
  const basis = costBasis(trades)

  const holdings = mine
    .map(([mint, h]) => {
      const { brand, token } = byMint.get(mint)!
      const p = prices[token.coinId]
      const price = p?.usd ?? null
      const value = price != null ? price * h.ui : null
      const b = basis.get(mint)
      // Cost is known for the tracked quantity; tokens that arrived from elsewhere have no Fairshare cost.
      const trackedQty = b ? Math.min(b.qty, h.ui) : 0
      const cost = b && b.qty > 0 ? (b.cost / b.qty) * trackedQty : null
      const trackedValue = price != null ? price * trackedQty : null
      const pnl = cost != null && trackedValue != null ? trackedValue - cost : null
      return {
        rwaId: brand.rwaId,
        brand: brand.brand,
        ticker: brand.ticker ?? null,
        symbol: token.symbol,
        issuer: token.issuer,
        mint,
        logo: logos[token.coinId] ?? null,
        qty: h.ui,
        price,
        change24hPct: p?.usd_24h_change ?? null,
        value,
        cost,
        pnl,
        pnlPct: pnl != null && cost ? (pnl / cost) * 100 : null,
        costCoverage: !b || b.qty <= 0 ? 'none' : trackedQty + 1e-9 < h.ui ? 'partial' : 'full',
      }
    })
    .sort((a, b) => (b.value ?? 0) - (a.value ?? 0))

  const sum = (xs: (number | null)[]) => xs.reduce<number>((s, x) => s + (x ?? 0), 0)
  const costed = holdings.filter((h) => h.cost != null)
  const totalCost = sum(costed.map((h) => h.cost))
  const totalPnl = sum(costed.map((h) => h.pnl))
  const activity = db
    .prepare(
      `SELECT rwa_id AS rwaId, symbol, side, usd_in AS usd, qty_ui AS qty, exec_price AS price, tx_sig AS txSig, status, created_at AS at
       FROM buys WHERE wallet = ? ORDER BY created_at DESC LIMIT 30`,
    )
    .all(wallet)

  return {
    wallet,
    totals: {
      value: sum(holdings.map((h) => h.value)),
      cost: totalCost,
      pnl: totalPnl,
      pnlPct: totalCost > 0 ? (totalPnl / totalCost) * 100 : null,
      realized: sum([...basis.values()].map((b) => b.realized)),
      change24hUsd: sum(holdings.map((h) => (h.value != null && h.change24hPct != null ? h.value - h.value / (1 + h.change24hPct / 100) : 0))),
    },
    cash: { usdc: held.get(USDC)?.ui ?? 0, sol: lamports / 1e9 },
    holdings,
    activity,
    asOf: new Date().toISOString(),
    attribution: 'Powered by Coingecko API',
  }
}
