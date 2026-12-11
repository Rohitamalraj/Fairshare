import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { decide, DEFAULTS, searchBrands, tokenStatus } from '../src/services/fairEngine.js'
import { costBasis } from '../src/services/portfolio.js'
import { BasketError, cycleStart, setSchedule } from '../src/services/basket.js'

// ── Verdict ────────────────────────────────────────────────────────────────
const row = (symbol: string, impactPct: number | null, extra: Partial<{ liquidityUsd: number; driftPct: number; reason: string }> = {}) => ({
  symbol,
  issuer: 'X',
  mint: symbol,
  impactPct,
  liquidityUsd: extra.liquidityUsd ?? null,
  driftPct: extra.driftPct ?? null,
  status: tokenStatus(impactPct, extra.reason ?? 'OK', DEFAULTS),
})

test('token status follows the impact thresholds', () => {
  assert.equal(tokenStatus(0.2, 'OK', DEFAULTS), 'OK')
  assert.equal(tokenStatus(0.5, 'OK', DEFAULTS), 'OK') // at the limit is still fine
  assert.equal(tokenStatus(0.51, 'OK', DEFAULTS), 'COSTLY')
  assert.equal(tokenStatus(5, 'OK', DEFAULTS), 'TRAP')
  assert.equal(tokenStatus(null, 'NO_ROUTE', DEFAULTS), 'NO_ROUTE')
  assert.equal(tokenStatus(null, 'UNAVAILABLE', DEFAULTS), 'QUOTE_UNAVAILABLE')
})

test('the cheapest buyable token wins and the verdict is FAIR', () => {
  const rows = [row('AAA', 0.4), row('BBB', 0.1), row('TRAP', 30)]
  const d = decide(rows, 'Acme', 50, DEFAULTS)
  assert.equal(d.level, 'FAIR')
  assert.equal(d.best?.symbol, 'BBB')
  assert.equal(rows.find((r) => r.symbol === 'BBB')!.status, 'BEST')
  assert.equal(d.warnings.length, 1)
  assert.match(d.warnings[0], /Avoid TRAP/)
})

test('ties on impact go to the deeper pool', () => {
  const d = decide([row('SHALLOW', 0.2, { liquidityUsd: 1_000 }), row('DEEP', 0.2, { liquidityUsd: 900_000 })], 'Acme', 10, DEFAULTS)
  assert.equal(d.best?.symbol, 'DEEP')
})

test('a listed share beats a cheaper pre-IPO token, and pre-IPO gets a warning', () => {
  const d = decide([{ ...row('PRE', 0.05), preIpo: true }, row('LISTED', 0.3)], 'Acme', 10, DEFAULTS)
  assert.equal(d.best?.symbol, 'LISTED')
  assert.equal(d.level, 'FAIR')
  assert.ok(d.warnings.some((w) => w.includes('Pre-IPO')))
})

test('only pre-IPO tokens: best of them, but CAUTION', () => {
  const d = decide([{ ...row('PRE1', 0.2), preIpo: true }, { ...row('PRE2', 0.1), preIpo: true }], 'Acme', 10, DEFAULTS)
  assert.equal(d.best?.symbol, 'PRE2')
  assert.equal(d.level, 'CAUTION')
})

test('CAUTION when even the best token is costly', () => {
  const d = decide([row('AAA', 1.2), row('BBB', 2)], 'Acme', 500, DEFAULTS)
  assert.equal(d.level, 'CAUTION')
  assert.match(d.text, /Try a smaller amount/)
})

test('CAUTION when the market is closed and the price has drifted', () => {
  const d = decide([row('AAA', 0.1, { driftPct: -4 })], 'Acme', 10, DEFAULTS)
  assert.equal(d.level, 'CAUTION')
  assert.match(d.text, /-4\.00%/)
})

test('AVOID when nothing can be bought, and never a best pick', () => {
  const d = decide([row('T1', 12), row('NR', null, { reason: 'NO_ROUTE' })], 'Acme', 50, DEFAULTS)
  assert.equal(d.level, 'AVOID')
  assert.equal(d.best, undefined)
})

test('an unavailable quote is flagged, not treated as a trap', () => {
  const d = decide([row('OK', 0.1), row('LATE', null, { reason: 'UNAVAILABLE' })], 'Acme', 10, DEFAULTS)
  assert.equal(d.level, 'FAIR')
  assert.ok(d.warnings.some((w) => /Couldn't get a live quote for LATE/.test(w)))
})

test('product search finds brands by alias', () => {
  assert.ok(searchBrands('coca cola').some((b) => b.ticker === 'KO'))
  assert.deepEqual(searchBrands('   '), [])
})

// ── Portfolio cost basis ───────────────────────────────────────────────────
const t = (side: 'buy' | 'sell', usd_in: number, qty_ui: number, at: number) => ({ mint: 'M', side, usd_in, qty_ui, created_at: at })

test('average cost across buys', () => {
  const b = costBasis([t('buy', 10, 1, 1), t('buy', 30, 2, 2)]).get('M')!
  assert.equal(b.qty, 3)
  assert.equal(b.cost, 40)
  assert.equal(b.realized, 0)
})

test('selling half keeps the average cost and books realised profit', () => {
  // 2 shares for $20 (avg $10); sell 1 for $15 → realised +$5, 1 share left costing $10
  const b = costBasis([t('buy', 20, 2, 1), t('sell', 15, 1, 2)]).get('M')!
  assert.equal(b.qty, 1)
  assert.equal(b.cost, 10)
  assert.equal(b.realized, 5)
})

test('trades are replayed in time order, whatever order they arrive in', () => {
  const b = costBasis([t('sell', 15, 1, 2), t('buy', 20, 2, 1)]).get('M')!
  assert.equal(b.realized, 5)
})

test('selling more than was tracked only books the tracked part', () => {
  // bought 1 here for $10; sold 2 (one came from elsewhere) for $30 → only 1 share's worth counts
  const b = costBasis([t('buy', 10, 1, 1), t('sell', 30, 2, 2)]).get('M')!
  assert.equal(b.qty, 0)
  assert.equal(b.realized, 5) // $15 for the tracked share minus its $10 cost
})

test('trades without a quantity are ignored', () => {
  assert.equal(costBasis([{ mint: 'M', side: 'buy', usd_in: 10, qty_ui: null, created_at: 1 }]).size, 0)
})

// ── Fair SIP week ──────────────────────────────────────────────────────────
test('the cycle starts at the most recent buy day and time', () => {
  const tue15 = { buy_dow: 2, buy_time_utc: '15:00' }
  // Thu 10 Dec 2026, 12:00 UTC → Tue 8 Dec 15:00 UTC
  assert.equal(new Date(cycleStart(tue15, Date.UTC(2026, 11, 10, 12))).toISOString(), '2026-12-08T15:00:00.000Z')
  // Tue 8 Dec 14:59 UTC, a minute before → the previous Tuesday
  assert.equal(new Date(cycleStart(tue15, Date.UTC(2026, 11, 8, 14, 59))).toISOString(), '2026-12-01T15:00:00.000Z')
  // exactly at the buy time → that same day
  assert.equal(new Date(cycleStart(tue15, Date.UTC(2026, 11, 8, 15))).toISOString(), '2026-12-08T15:00:00.000Z')
})

test('schedule changes are validated', () => {
  const wallet = '11111111111111111111111111111112'
  assert.deepEqual(setSchedule({ wallet, buyDow: 4, buyTimeUtc: '18:00' }), { ok: true, buyDow: 4, buyTimeUtc: '18:00' })
  assert.throws(() => setSchedule({ wallet, buyDow: 7, buyTimeUtc: '18:00' }), BasketError)
  assert.throws(() => setSchedule({ wallet, buyDow: 1, buyTimeUtc: '25:00' }), BasketError)
  assert.throws(() => setSchedule({ wallet: 'nope', buyDow: 1, buyTimeUtc: '10:00' }), BasketError)
})

// ── Order guards (all fail before any network call) ────────────────────────
test('buy and sell requests reject bad input', async () => {
  const { prepareSwap, prepareSell, OrderError } = await import('../src/services/orders.js')
  const w = '11111111111111111111111111111112'
  const mint = 'So11111111111111111111111111111111111111112' // a real address, but not a Fairshare stock
  await assert.rejects(prepareSwap({ wallet: 'nope', mint, amountUsd: 5 }), OrderError)
  await assert.rejects(prepareSwap({ wallet: w, mint, amountUsd: 0.5 }), /amount must be/)
  await assert.rejects(prepareSwap({ wallet: w, mint, amountUsd: 5000 }), /amount must be/)
  await assert.rejects(prepareSwap({ wallet: w, mint, amountUsd: 5 }), /not in the Fairshare list/)
  await assert.rejects(prepareSell({ wallet: w, mint, fraction: 0 }), /fraction/)
  await assert.rejects(prepareSell({ wallet: w, mint, fraction: 1.5 }), /fraction/)
  await assert.rejects(prepareSell({ wallet: w, mint, fraction: 0.5 }), /not in the Fairshare list/)
})
