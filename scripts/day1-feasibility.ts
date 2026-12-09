// Day-1 go/no-go checks T1–T3 (brief §22).
// Run from server/:  npx tsx --env-file=.env ../scripts/day1-feasibility.ts
import { mkdirSync, writeFileSync } from 'node:fs'

const BASE = process.env.COINGECKO_BASE_URL ?? 'https://pro-api.coingecko.com/api/v3'
const KEY = process.env.COINGECKO_API_KEY
if (!KEY) throw new Error('COINGECKO_API_KEY missing in server/.env')

const OUT = new URL('./out/', import.meta.url)
mkdirSync(OUT, { recursive: true })
const save = (name: string, data: unknown) => writeFileSync(new URL(name, OUT), JSON.stringify(data, null, 2))

async function cg(path: string): Promise<any> {
  const res = await fetch(BASE + path, { headers: { 'x-cg-pro-api-key': KEY!, accept: 'application/json' } })
  const text = await res.text()
  if (!res.ok) throw new Error(`${res.status} ${path}: ${text.slice(0, 200)}`)
  return JSON.parse(text)
}

const WANT = ['nvidia', 'apple', 'starbucks', 'coca-cola', 'mcdonald', 'tesla', 'nike', 'pepsico', 'amazon']
const TSLAX_POOL = '8aDaBQkTrS6HVMjyc6EZebgdiaXhLYGriDWKWWp1NpFF'
const results: Record<string, string> = {}

// ---------- T1 ----------
console.log('\n== T1: RWA list + tokenized versions with Solana addresses')
const list = await cg('/rwas/list?asset_type=stock')
const arr: any[] = Array.isArray(list) ? list : (list.data ?? list.rwas ?? [])
save('rwas-list.json', list)
console.log(`rwas/list returned ${arr.length} stock RWAs. Sample keys: ${Object.keys(arr[0] ?? {}).join(', ')}`)

const solanaMints: { company: string; symbol: string; issuer: string; mint: string; coinId: string }[] = []
for (const want of WANT) {
  const hit = arr.find((r) => `${r.id} ${r.name}`.toLowerCase().includes(want))
  if (!hit) { console.log(`  ${want}: not in list`); continue }
  try {
    const d = await cg(`/rwas/${hit.id}?tokens=true&tokenized_market_data=true`)
    save(`rwa-${hit.id}.json`, d)
    const tokens: any[] = d.tokens ?? []
    const sol = tokens.filter((t) => t.platforms?.solana)
    for (const t of sol) solanaMints.push({ company: hit.id, symbol: t.symbol, issuer: t.issuer_details?.name ?? '?', mint: t.platforms.solana, coinId: t.id })
    console.log(`  ${hit.id}: ${tokens.length} tokens, ${sol.length} on Solana → ${sol.map((t) => `${t.symbol}(${t.issuer_details?.name ?? '?'})`).join(', ') || '—'}`)
  } catch (e) { console.log(`  ${hit.id}: ERROR ${(e as Error).message}`) }
}
save('solana-mints.json', solanaMints)
results.T1 = solanaMints.length > 0 ? `PASS (${solanaMints.length} Solana tokens)` : 'FAIL (no Solana addresses)'

// ---------- T2 ----------
console.log('\n== T2: Solana pools per mint')
let poolsOk = 0
const mainPools: Record<string, string> = {}
for (const m of solanaMints.slice(0, 12)) {
  try {
    const p = await cg(`/onchain/networks/solana/tokens/${m.mint}/pools`)
    const pools: any[] = p.data ?? []
    const best = pools.map((x) => ({ addr: x.attributes?.address, liq: Number(x.attributes?.reserve_in_usd ?? 0), name: x.attributes?.name }))
      .sort((a, b) => b.liq - a.liq)[0]
    if (best) { poolsOk++; mainPools[m.symbol] = best.addr }
    console.log(`  ${m.symbol.padEnd(8)} ${pools.length} pools, top liq $${Math.round(best?.liq ?? 0).toLocaleString()} ${best?.name ?? ''}`)
  } catch (e) { console.log(`  ${m.symbol}: ERROR ${(e as Error).message}`) }
}
save('main-pools.json', mainPools)
results.T2 = poolsOk >= 3 ? `PASS (${poolsOk} tokens with pools)` : `FAIL (${poolsOk})`

// ---------- T3 ----------
console.log('\n== T3: hourly OHLCV with weekend candles (TSLAx pool)')
try {
  const o = await cg(`/onchain/networks/solana/pools/${TSLAX_POOL}/ohlcv/hour?aggregate=1&limit=1000`)
  const rows: number[][] = o.data?.attributes?.ohlcv_list ?? []
  save('tslax-ohlcv-hour.json', rows)
  const weekend = rows.filter(([t]) => [0, 6].includes(new Date(t * 1000).getUTCDay()))
  // Fri 16:00 ET close = 21:00 UTC (EST, Nov–Mar)
  const friClose = rows.filter(([t]) => { const d = new Date(t * 1000); return d.getUTCDay() === 5 && d.getUTCHours() === 20 })
  const span = rows.length ? `${new Date(rows.at(-1)![0] * 1000).toISOString()} → ${new Date(rows[0][0] * 1000).toISOString()}` : '—'
  console.log(`  ${rows.length} hourly candles (${span}); weekend candles: ${weekend.length}; Fri 15:00–16:00 ET candles: ${friClose.length}`)
  results.T3 = weekend.length > 10 && friClose.length > 0 ? `PASS (${weekend.length} weekend candles)` : `FAIL (weekend ${weekend.length}, fri-close ${friClose.length})`
} catch (e) { results.T3 = `FAIL ${(e as Error).message}` }

console.log('\n== Summary'); for (const [k, v] of Object.entries(results)) console.log(`  ${k}: ${v}`)
console.log(`\nRaw responses saved in scripts/out/ (gitignored).`)
