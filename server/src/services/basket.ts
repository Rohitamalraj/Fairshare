// Weekly Fair SIP basket (brief section 15). Non-custodial v1: the server works out what is due and whether the
// price is fair; every buy still needs the user's tap and wallet signature.
// Note: wallet addresses are not yet authenticated (no signed session), so anyone who knows an address can read
// or edit its basket. Acceptable for the hackathon build; add SIWS-backed sessions before a public launch.
import { db } from '../db.js'
import { brands, verdict } from './fairEngine.js'

export const SIP_LIMITS = { minWeeklyUsd: 1, maxWeeklyUsd: 1_000, maxItems: 10 }
const WINDOW_MS = 72 * 3600_000 // brief 15.2: keep re-checking for up to 72 h after the buy time
const WEEK_MS = 7 * 24 * 3600_000

export class BasketError extends Error {
  constructor(message: string, public status: 400 | 404 | 409 = 400) {
    super(message)
  }
}

const isAddress = (s: unknown): s is string => typeof s === 'string' && /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(s)
export function requireWallet(w: unknown): string {
  if (!isAddress(w)) throw new BasketError('wallet must be a Solana address')
  return w
}

type User = { wallet: string; buy_dow: number; buy_time_utc: string }
function user(wallet: string): User {
  db.prepare('INSERT OR IGNORE INTO users (wallet, created_at) VALUES (?, ?)').run(wallet, Date.now())
  return db.prepare('SELECT wallet, buy_dow, buy_time_utc FROM users WHERE wallet = ?').get(wallet) as User
}

/** Start of the current weekly cycle: the most recent buy day/time at or before `now` (UTC). */
export function cycleStart(u: Pick<User, 'buy_dow' | 'buy_time_utc'>, now = Date.now()): number {
  const [hh, mm] = u.buy_time_utc.split(':').map(Number)
  const d = new Date(now)
  const t = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), hh, mm)
  let start = t - ((d.getUTCDay() - u.buy_dow + 7) % 7) * 86_400_000
  if (start > now) start -= WEEK_MS
  return start
}

export type ItemStatus = 'BOUGHT' | 'BUY_NOW' | 'WAIT' | 'MISSED' | 'NEXT_WEEK'

export async function getBasket(walletIn: unknown) {
  const wallet = requireWallet(walletIn)
  const u = user(wallet)
  const now = Date.now()
  const start = cycleStart(u, now)
  const rows = db
    .prepare('SELECT rwa_id, brand, weekly_usd, created_at FROM basket_items WHERE wallet = ? AND active = 1 ORDER BY created_at')
    .all(wallet) as { rwa_id: string; brand: string; weekly_usd: number; created_at: number }[]
  const boughtStmt = db.prepare(
    "SELECT COALESCE(SUM(usd_in), 0) AS usd FROM buys WHERE wallet = ? AND rwa_id = ? AND side = 'buy' AND status = 'confirmed' AND created_at >= ?",
  )

  // Verdicts run one after another: the Jupiter client is a serial queue anyway, and this keeps CoinGecko calls calm.
  const items = []
  for (const r of rows) {
    const boughtUsd = Number((boughtStmt.get(wallet, r.rwa_id, start) as { usd: number }).usd)
    let level: 'FAIR' | 'CAUTION' | 'AVOID' | null = null
    let text: string | null = null
    let symbol: string | null = null
    try {
      const v = await verdict(r.rwa_id, r.weekly_usd)
      if (v) {
        level = v.verdict.level
        text = v.verdict.text
        symbol = v.tokens.find((t) => t.mint === v.verdict.recommendedMint)?.symbol ?? null
      }
    } catch {
      // market data down: show the item without a verdict rather than failing the whole basket
    }
    // Added after this week's window closed: it starts next cycle rather than counting as skipped.
    const closed = now - start > WINDOW_MS
    const status: ItemStatus =
      boughtUsd + 1e-6 >= r.weekly_usd ? 'BOUGHT' : closed && r.created_at > start + WINDOW_MS ? 'NEXT_WEEK' : closed ? 'MISSED' : level === 'FAIR' ? 'BUY_NOW' : 'WAIT'
    items.push({ rwaId: r.rwa_id, brand: r.brand, weeklyUsd: r.weekly_usd, boughtThisWeekUsd: boughtUsd, status, level, verdictText: text, symbol })
  }

  return {
    wallet,
    schedule: { buyDow: u.buy_dow, buyTimeUtc: u.buy_time_utc, cycleStart: new Date(start).toISOString(), nextBuyAt: new Date(start + WEEK_MS).toISOString(), windowHours: WINDOW_MS / 3600_000 },
    weeklyTotalUsd: items.reduce((s, i) => s + i.weeklyUsd, 0),
    items,
    attribution: 'Powered by Coingecko API',
  }
}

export function upsertItem(body: { wallet?: unknown; rwaId?: unknown; weeklyUsd?: unknown }) {
  const wallet = requireWallet(body.wallet)
  const weeklyUsd = Number(body.weeklyUsd)
  if (!(weeklyUsd >= SIP_LIMITS.minWeeklyUsd && weeklyUsd <= SIP_LIMITS.maxWeeklyUsd))
    throw new BasketError(`weekly amount must be $${SIP_LIMITS.minWeeklyUsd}–$${SIP_LIMITS.maxWeeklyUsd}`)
  const b = brands.find((x) => x.rwaId === body.rwaId)
  if (!b) throw new BasketError('unknown brand', 404)
  user(wallet)
  const exists = db.prepare('SELECT 1 FROM basket_items WHERE wallet = ? AND rwa_id = ? AND active = 1').get(wallet, b.rwaId)
  if (!exists) {
    const n = (db.prepare('SELECT COUNT(*) AS n FROM basket_items WHERE wallet = ? AND active = 1').get(wallet) as { n: number }).n
    if (n >= SIP_LIMITS.maxItems) throw new BasketError(`a Fair SIP holds at most ${SIP_LIMITS.maxItems} brands`, 409)
  }
  db.prepare(
    `INSERT INTO basket_items (wallet, rwa_id, brand, weekly_usd, active, created_at) VALUES (?, ?, ?, ?, 1, ?)
     ON CONFLICT (wallet, rwa_id) DO UPDATE SET weekly_usd = excluded.weekly_usd, active = 1`,
  ).run(wallet, b.rwaId, b.brand, weeklyUsd, Date.now())
  return { ok: true, rwaId: b.rwaId, brand: b.brand, weeklyUsd }
}

export function removeItem(body: { wallet?: unknown; rwaId?: unknown }) {
  const wallet = requireWallet(body.wallet)
  const r = db.prepare('UPDATE basket_items SET active = 0 WHERE wallet = ? AND rwa_id = ? AND active = 1').run(wallet, String(body.rwaId ?? ''))
  if (r.changes === 0) throw new BasketError('not in your Fair SIP', 404)
  return { ok: true }
}

/** Weekly buy day and time (UTC). The app converts from the user's local time before sending. */
export function setSchedule(body: { wallet?: unknown; buyDow?: unknown; buyTimeUtc?: unknown }) {
  const wallet = requireWallet(body.wallet)
  const dow = Number(body.buyDow)
  const time = String(body.buyTimeUtc ?? '')
  if (!Number.isInteger(dow) || dow < 0 || dow > 6) throw new BasketError('buyDow must be 0 (Sunday) to 6 (Saturday)')
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) throw new BasketError('buyTimeUtc must be HH:MM')
  user(wallet)
  db.prepare('UPDATE users SET buy_dow = ?, buy_time_utc = ? WHERE wallet = ?').run(dow, time, wallet)
  return { ok: true, buyDow: dow, buyTimeUtc: time }
}

/** Confirmed buys grouped by token, plus the most recent buys. */
export function getHistory(walletIn: unknown) {
  const wallet = requireWallet(walletIn)
  const holdings = db
    .prepare(
      `SELECT rwa_id AS rwaId, symbol, issuer, mint, SUM(usd_in) AS usdIn, SUM(qty_ui) AS qty, COUNT(*) AS buys
       FROM buys WHERE wallet = ? AND side = 'buy' AND status = 'confirmed' GROUP BY mint ORDER BY usdIn DESC`,
    )
    .all(wallet)
  const recent = db
    .prepare('SELECT rwa_id AS rwaId, symbol, usd_in AS usdIn, qty_ui AS qty, exec_price AS execPrice, tx_sig AS txSig, status, created_at AS at FROM buys WHERE wallet = ? ORDER BY created_at DESC LIMIT 20')
    .all(wallet)
  return { holdings, recent }
}
