// US equity regular session: 09:30–16:00 America/New_York, Mon–Fri, minus NYSE holidays.
export type MarketStatus = 'OPEN' | 'PRE_POST' | 'CLOSED_OVERNIGHT' | 'WEEKEND' | 'HOLIDAY'

// NYSE full-day closures 2026–2027 (ET dates)
const HOLIDAYS = new Set([
  '2026-01-01', '2026-01-19', '2026-02-16', '2026-04-03', '2026-05-25', '2026-06-19', '2026-07-03',
  '2026-09-07', '2026-11-26', '2026-12-25',
  '2027-01-01', '2027-01-18', '2027-02-15', '2027-03-26', '2027-05-31', '2027-06-18', '2027-07-05',
  '2027-09-06', '2027-11-25', '2027-12-24',
])

const fmt = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/New_York', weekday: 'short', year: 'numeric', month: '2-digit', day: '2-digit', hour: 'numeric', minute: 'numeric', hourCycle: 'h23',
})
export function ny(ms: number) {
  const p = Object.fromEntries(fmt.formatToParts(ms).map((x) => [x.type, x.value]))
  return { dow: p.weekday as string, date: `${p.year}-${p.month}-${p.day}`, mins: Number(p.hour) * 60 + Number(p.minute) }
}

const OPEN = 9 * 60 + 30, CLOSE = 16 * 60
const isTradingDay = (n: ReturnType<typeof ny>) => !['Sat', 'Sun'].includes(n.dow) && !HOLIDAYS.has(n.date)
const inSession = (ms: number) => { const n = ny(ms); return isTradingDay(n) && n.mins >= OPEN && n.mins < CLOSE }

export function marketStatus(ms = Date.now()): MarketStatus {
  const n = ny(ms)
  if (['Sat', 'Sun'].includes(n.dow)) return 'WEEKEND'
  if (HOLIDAYS.has(n.date)) return 'HOLIDAY'
  if (n.mins >= OPEN && n.mins < CLOSE) return 'OPEN'
  if (n.mins >= 4 * 60 && n.mins < 20 * 60) return 'PRE_POST'
  return 'CLOSED_OVERNIGHT'
}

/** Next regular-session open, scanning forward in 15-minute steps (max 6 days). */
export function nextOpen(ms = Date.now()): number | null {
  const step = 15 * 60_000
  let t = Math.ceil(ms / step) * step
  for (let i = 0; i < 6 * 96; i++, t += step) if (inSession(t) && !inSession(t - step)) return t
  return null
}

/** Last price recorded inside a regular session, from a [ms, price][] series (ascending). */
export function lastSessionPrice(series: [number, number][]): { price: number; at: number } | null {
  for (let i = series.length - 1; i >= 0; i--) if (inSession(series[i][0])) return { price: series[i][1], at: series[i][0] }
  return null
}
