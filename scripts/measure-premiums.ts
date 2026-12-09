// T4: weekend premium + price impact measurement (brief §22).
// Run from server/:  npx tsx --env-file=.env ../scripts/measure-premiums.ts
import { readFileSync, writeFileSync } from 'node:fs'

const BASE = process.env.COINGECKO_BASE_URL ?? 'https://pro-api.coingecko.com/api/v3'
const KEY = process.env.COINGECKO_API_KEY!
const JUP = process.env.JUPITER_SWAP_BASE ?? 'https://lite-api.jup.ag/swap/v1'
const USDC = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'
const OUT = new URL('./out/', import.meta.url)

type Mint = { company: string; symbol: string; issuer: string; mint: string; coinId: string }
const mints: Mint[] = JSON.parse(readFileSync(new URL('solana-mints.json', OUT), 'utf8'))

async function cg(path: string): Promise<any> {
  const r = await fetch(BASE + path, { headers: { 'x-cg-pro-api-key': KEY } })
  if (!r.ok) throw new Error(`${r.status} ${(await r.text()).slice(0, 120)}`)
  return r.json()
}

// New York local time parts
const fmt = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', weekday: 'short', hour: 'numeric', minute: 'numeric', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit' })
function ny(ms: number) {
  const p = Object.fromEntries(fmt.formatToParts(ms).map((x) => [x.type, x.value]))
  return { dow: p.weekday as string, h: Number(p.hour), m: Number(p.minute), date: `${p.year}-${p.month}-${p.day}` }
}
const pct = (a: number, b: number) => (a / b - 1) * 100
const q = (xs: number[], p: number) => { if (!xs.length) return NaN; const s = [...xs].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(p * s.length))] }
const f = (x: number) => (Number.isFinite(x) ? x.toFixed(2) : '—')

async function impact(mint: string, usd: number) {
  // maxAccounts=33 returns NO_ROUTES_FOUND for Ondo tokens (measured Dec 9); retry without it.
  for (const extra of ['&maxAccounts=33', '']) {
    try {
      const r = await fetch(`${JUP}/quote?inputMint=${USDC}&outputMint=${mint}&amount=${usd * 1e6}&slippageBps=50${extra}`)
      if (!r.ok) continue
      const j: any = await r.json()
      return Number(j.priceImpactPct) * 100
    } catch {}
  }
  return NaN
}

const rows: any[] = []
for (const m of mints) {
  let series: [number, number][] = []
  try {
    const d = await cg(`/coins/${m.coinId}/market_chart?vs_currency=usd&days=60`)
    series = d.prices ?? []
  } catch (e) { console.log(`${m.symbol}: market_chart ERROR ${(e as Error).message}`) }

  // group by weekend: R = last price in Fri 15:00–16:00 NY; weekend = after Fri 16:00 until Mon 09:30; open = first price Mon >= 09:30
  const weekends: { R: number; wk: number[]; open?: number }[] = []
  let cur: { R: number; wk: number[]; open?: number } | null = null
  for (const [t, p] of series) {
    const n = ny(t)
    if (n.dow === 'Fri' && n.h === 15) { cur = { R: p, wk: [] }; weekends.push(cur); continue }
    if (!cur) continue
    const isWeekend = (n.dow === 'Fri' && n.h >= 16) || n.dow === 'Sat' || n.dow === 'Sun' || (n.dow === 'Mon' && (n.h < 9 || (n.h === 9 && n.m < 30)))
    if (isWeekend) cur.wk.push(p)
    else if (n.dow === 'Mon' && cur.open === undefined) cur.open = p
  }
  const full = weekends.filter((w) => w.wk.length > 5)
  const prem = full.flatMap((w) => w.wk.map((p) => pct(p, w.R)))
  const vsOpen = full.filter((w) => w.open).flatMap((w) => w.wk.map((p) => pct(p, w.open!)))

  const [i50, i500, i5k] = [await impact(m.mint, 50), await impact(m.mint, 500), await impact(m.mint, 5000)]
  const row = {
    symbol: m.symbol, issuer: m.issuer, points: series.length, weekends: full.length,
    premMedAbs: q(prem.map(Math.abs), 0.5), premP90Abs: q(prem.map(Math.abs), 0.9), premMaxAbs: q(prem.map(Math.abs), 1),
    vsMonOpenMed: q(vsOpen, 0.5), vsMonOpenP90: q(vsOpen, 0.9),
    impact50: i50, impact500: i500, impact5k: i5k,
  }
  rows.push(row)
  console.log(`${m.symbol.padEnd(8)} ${m.issuer.padEnd(20)} pts=${String(series.length).padStart(4)} wkends=${full.length} |prem| med ${f(row.premMedAbs)}% p90 ${f(row.premP90Abs)}% max ${f(row.premMaxAbs)}% | vs Mon open med ${f(row.vsMonOpenMed)}% p90 ${f(row.vsMonOpenP90)}% | impact $50 ${f(i50)}% $500 ${f(i500)}% $5k ${f(i5k)}%`)
}
writeFileSync(new URL('premiums.json', OUT), JSON.stringify(rows, null, 2))
console.log('\nSaved scripts/out/premiums.json')
