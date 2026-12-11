// Rebuilds data/brands.json from CoinGecko: every tokenized stock with a Solana mint, grouped by company,
// kept only if Jupiter can route a $5 USDC buy right now. Existing entries (and their hand-written aliases) are kept.
// Run: node --env-file=.env --import tsx scripts/build-brands.ts [--dry]
import { readFileSync, writeFileSync } from 'node:fs'
import { quoteBuy } from '../src/services/jupiter.js'

type Kind = 'listed' | 'pre-ipo'
type Token = { issuer: string; symbol: string; coinId: string; solanaMint: string; decimals: number | null; kind?: Kind }
type Brand = { brand: string; ticker: string; rwaId: string; aliases: string[]; tokens: Token[] }

const DRY = process.argv.includes('--dry')
const KEY = process.env.COINGECKO_API_KEY!
const BASE = process.env.COINGECKO_BASE_URL || 'https://pro-api.coingecko.com/api/v3'
const RPC = process.env.SOLANA_RPC_URL || 'https://api.mainnet-beta.solana.com'
const BRANDS = new URL('../data/brands.json', import.meta.url)

const cg = async (p: string) => {
  const r = await fetch(BASE + p, { headers: { 'x-cg-pro-api-key': KEY, accept: 'application/json' } })
  if (!r.ok) throw new Error(`coingecko ${p} -> ${r.status}`)
  return r.json() as Promise<any>
}

// Issuer from CoinGecko id/name; null = not a stock token we list (meme coins, the Securitize company token, unknowns).
const ISSUERS: [RegExp, string, Kind][] = [
  [/xstock/, 'xStocks', 'listed'],
  [/ondo/, 'Ondo Finance', 'listed'],
  [/backpack/, 'Backpack Securities', 'listed'],
  [/securitize-tokenized|securitize tokenized/, 'Securitize', 'listed'],
  [/rstock/, 'Remora Markets', 'listed'],
  [/prestock/, 'PreStocks', 'pre-ipo'],
  [/tessera/, 'Tessera', 'pre-ipo'],
  [/republic/, 'Republic', 'pre-ipo'],
]
const issuerOf = (id: string, name: string) => {
  const s = `${id} ${name}`.toLowerCase()
  for (const [re, issuer, kind] of ISSUERS) if (re.test(s)) return { issuer, kind }
  return null
}
const SUFFIX: Record<string, RegExp> = { xStocks: /x$/i, 'Ondo Finance': /on$/i, 'Remora Markets': /r$/i }
const tickerOf = (symbol: string, issuer: string) => symbol.replace(SUFFIX[issuer] ?? /$^/, '').toUpperCase()
const company = (name: string) =>
  name.replace(/\s*\(.*\)\s*$/, '').replace(/\s+(xStocks?|PreStocks|rStock|Pre-IPO)$/i, '').replace(/\s+Common Stock$/i, '').replace(/,?\s+(Inc|Co|Corp)\.?$/i, '').trim()
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').replace(/\b(inc|corp|corporation|co|ltd|plc|group|holdings|technologies|company|class [a-z])\b/g, '').replace(/\s+/g, ' ').trim()
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

async function decimals(mints: string[]) {
  const out = new Map<string, number>()
  for (let i = 0; i < mints.length; i += 100) {
    const chunk = mints.slice(i, i + 100)
    const r = await fetch(RPC, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'getMultipleAccounts', params: [chunk, { encoding: 'jsonParsed' }] }) })
    const j: any = await r.json()
    j.result?.value?.forEach((a: any, k: number) => { const d = a?.data?.parsed?.info?.decimals; if (typeof d === 'number') out.set(chunk[k], d) })
  }
  return out
}

const existing: Brand[] = JSON.parse(readFileSync(BRANDS, 'utf8'))
const knownMints = new Set(existing.flatMap((b) => b.tokens.map((t) => t.solanaMint)))

// 1. Every coin in the tokenized-stock categories, with volume.
const CATS = ['tokenized-stock', 'xstocks-ecosystem', 'tokenized-pre-ipo-stocks', 'remora-markets-tokenized-rstocks']
const coins = new Map<string, { id: string; symbol: string; name: string; vol: number }>()
for (const c of CATS) for (let page = 1; page <= 8; page++) {
  const rows: any[] = await cg(`/coins/markets?vs_currency=usd&category=${c}&per_page=250&page=${page}`)
  for (const r of rows) coins.set(r.id, { id: r.id, symbol: r.symbol, name: r.name, vol: r.total_volume ?? 0 })
  if (rows.length < 250) break
}
// 2. Their Solana mints.
const list: any[] = await cg('/coins/list?include_platform=true')
const candidates = list
  .filter((c) => coins.has(c.id) && c.platforms?.solana && !knownMints.has(c.platforms.solana))
  .map((c) => ({ ...coins.get(c.id)!, mint: c.platforms.solana as string, iss: issuerOf(c.id, c.name) }))
  .filter((c) => c.iss && c.vol > 0)
console.log(`candidates with volume: ${candidates.length}`)

// 3. Tradable now? One $5 quote each (the service queues calls to respect Jupiter's limits).
const tradable: typeof candidates = []
let n = 0
for (const c of candidates) {
  const q = await quoteBuy(c.mint, 5, { fresh: true }).catch(() => ({ quote: null }))
  if (q.quote && q.quote.priceImpactPct < 5) tradable.push(c)
  if (++n % 25 === 0) console.log(`  quoted ${n}/${candidates.length}, tradable ${tradable.length}`)
}
const dec = await decimals(tradable.map((t) => t.mint))

// 4. Group: listed tokens by ticker; pre-IPO tokens join the listed company of the same name, else their own entry.
const byTicker = new Map(existing.map((b) => [b.ticker.toUpperCase(), b]))
const byName = new Map(existing.map((b) => [norm(b.brand), b]))
const added: string[] = []
const ensure = (ticker: string, name: string) => {
  let b = byTicker.get(ticker) ?? byName.get(norm(name))
  if (!b) {
    b = { brand: name, ticker, rwaId: slug(name), aliases: [], tokens: [] }
    existing.push(b); byTicker.set(ticker, b); byName.set(norm(name), b); added.push(name)
  }
  for (const a of [name.toLowerCase(), ticker.toLowerCase()]) if (a && !b.aliases.includes(a)) b.aliases.push(a)
  return b
}
const ordered = [...tradable].sort((a, b) => (a.iss!.kind === 'pre-ipo' ? 1 : 0) - (b.iss!.kind === 'pre-ipo' ? 1 : 0))
for (const c of ordered) {
  const name = company(c.name)
  const b = c.iss!.kind === 'pre-ipo'
    ? ensure(byName.get(norm(name))?.ticker ?? slug(name).toUpperCase(), byName.get(norm(name))?.brand ?? name)
    : ensure(tickerOf(c.symbol, c.iss!.issuer), name)
  b.tokens.push({ issuer: c.iss!.issuer, symbol: c.symbol.toUpperCase(), coinId: c.id, solanaMint: c.mint, decimals: dec.get(c.mint) ?? null, ...(c.iss!.kind === 'pre-ipo' ? { kind: 'pre-ipo' as const } : {}) })
}

// 5. Active but unroutable listed tokens (Ondo, mostly) join companies we already list, so the verdict can show
//    "this version can't be bought right now" next to one that can. No new brands from these.
const tradableMints = new Set(tradable.map((t) => t.mint))
const extra = candidates.filter((c) => !tradableMints.has(c.mint) && c.iss!.kind === 'listed' && c.vol > 10_000 && byTicker.has(tickerOf(c.symbol, c.iss!.issuer)))
const extraDec = await decimals(extra.map((c) => c.mint))
for (const c of extra) {
  const b = byTicker.get(tickerOf(c.symbol, c.iss!.issuer))!
  if (b.tokens.some((t) => t.issuer === c.iss!.issuer)) continue
  b.tokens.push({ issuer: c.iss!.issuer, symbol: c.symbol.toUpperCase(), coinId: c.id, solanaMint: c.mint, decimals: extraDec.get(c.mint) ?? null })
}
console.log(`unroutable tokens attached to listed companies: ${extra.length}`)

const total = existing.reduce((s, b) => s + b.tokens.length, 0)
console.log(`tradable new tokens: ${tradable.length}; brands now ${existing.length} (+${added.length}), tokens ${total}`)
const perIssuer: Record<string, number> = {}
for (const b of existing) for (const t of b.tokens) perIssuer[t.issuer] = (perIssuer[t.issuer] ?? 0) + 1
console.log(perIssuer)
for (const b of existing.filter((x) => added.includes(x.brand)))
  console.log(`  + ${b.brand} (${b.ticker}): ${b.tokens.map((t) => `${t.symbol}/${t.issuer}${t.kind ? '/' + t.kind : ''}`).join(', ')}`)
if (!DRY) writeFileSync(BRANDS, JSON.stringify(existing, null, 2) + '\n')
