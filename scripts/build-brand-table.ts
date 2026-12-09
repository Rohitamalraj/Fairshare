// Generates server/data/brands.json from CoinGecko RWA data (only brands with a Solana mint).
// Run from server/:  npx tsx --env-file=.env ../scripts/build-brand-table.ts
import { mkdirSync, writeFileSync } from 'node:fs'

const BASE = process.env.COINGECKO_BASE_URL ?? 'https://pro-api.coingecko.com/api/v3'
const KEY = process.env.COINGECKO_API_KEY!
async function cg(path: string): Promise<any> {
  const r = await fetch(BASE + path, { headers: { 'x-cg-pro-api-key': KEY } })
  if (!r.ok) throw new Error(`${r.status} ${path}`)
  return r.json()
}

// brand → search term in the RWA list, ticker, aliases (incl. sub-brands people actually snap)
const BRANDS: [string, string, string, string[]][] = [
  ['Coca-Cola', 'coca-cola', 'KO', ['coke', 'coca cola', 'sprite', 'fanta', 'minute maid', 'dasani', 'costa coffee']],
  ["McDonald's", 'mcdonald', 'MCD', ['mcdonalds', 'mcd', 'big mac', 'happy meal']],
  ['Starbucks', 'starbucks', 'SBUX', ['starbucks coffee']],
  ['Nike', 'nike', 'NKE', ['jordan', 'air jordan', 'converse']],
  ['PepsiCo', 'pepsico', 'PEP', ['pepsi', "lay's", 'lays', 'doritos', 'cheetos', 'gatorade', 'quaker', '7up', 'mountain dew']],
  ['Apple', 'apple', 'AAPL', ['iphone', 'ipad', 'macbook', 'airpods', 'apple watch', 'mac']],
  ['Amazon', 'amazon', 'AMZN', ['whole foods', 'kindle', 'alexa', 'prime', 'aws']],
  ['Tesla', 'tesla', 'TSLA', ['model 3', 'model y', 'model s', 'model x', 'cybertruck']],
  ['NVIDIA', 'nvidia', 'NVDA', ['geforce', 'rtx']],
  ['Microsoft', 'microsoft', 'MSFT', ['windows', 'xbox', 'office', 'linkedin', 'github', 'surface']],
  ['Alphabet', 'alphabet', 'GOOGL', ['google', 'youtube', 'android', 'pixel', 'gmail', 'chrome']],
  ['Meta', 'meta platforms', 'META', ['facebook', 'instagram', 'whatsapp', 'threads', 'oculus', 'ray-ban meta']],
  ['Netflix', 'netflix', 'NFLX', []],
  ['Walmart', 'walmart', 'WMT', ['flipkart', 'sams club', "sam's club"]],
  ['Costco', 'costco', 'COST', ['kirkland']],
  ['Visa', 'visa', 'V', []],
  ['Mastercard', 'mastercard', 'MA', []],
  ['Disney', 'walt disney', 'DIS', ['disney', 'marvel', 'pixar', 'hotstar', 'espn']],
  ['Procter & Gamble', 'procter', 'PG', ['gillette', 'pampers', 'tide', 'oral-b', 'head & shoulders', 'ariel', 'olay', 'vicks']],
  ['Johnson & Johnson', 'johnson & johnson', 'JNJ', ['band-aid', 'listerine', 'neutrogena']],
  ['Spotify', 'spotify', 'SPOT', []],
  ['Uber', 'uber', 'UBER', ['uber eats']],
  ['AMD', 'advanced micro devices', 'AMD', ['ryzen', 'radeon']],
  ['Intel', 'intel', 'INTC', []],
  ['Robinhood', 'robinhood', 'HOOD', []],
  ['Coinbase', 'coinbase', 'COIN', []],
]

const list: any[] = await cg('/rwas/list?asset_type=stock')
const out: any[] = []
for (const [brand, term, ticker, aliases] of BRANDS) {
  const hit = list.find((r) => r.name.toLowerCase().includes(term) || r.id === term)
    ?? list.find((r) => r.symbol?.toUpperCase() === ticker)
  if (!hit) { console.log(`  ${brand}: not found`); continue }
  const d = await cg(`/rwas/${hit.id}?tokens=true`)
  const tokens = []
  for (const t of (d.tokens ?? []).filter((t: any) => t.platforms?.solana)) {
    let decimals: number | null = null
    try { decimals = (await cg(`/coins/${t.id}`)).detail_platforms?.solana?.decimal_place ?? null } catch {}
    tokens.push({ issuer: t.issuer_details?.name ?? 'Unknown', symbol: String(t.symbol).toUpperCase(), coinId: t.id, solanaMint: t.platforms.solana, decimals })
  }
  if (!tokens.length) { console.log(`  ${brand} (${hit.id}): no Solana tokens`); continue }
  out.push({ brand, ticker, rwaId: hit.id, aliases: [brand.toLowerCase(), ticker.toLowerCase(), ...aliases], tokens })
  console.log(`  ${brand.padEnd(18)} ${hit.id.padEnd(22)} ${tokens.map((t) => `${t.symbol}(${t.issuer})`).join(', ')}`)
}
const dir = new URL('../server/data/', import.meta.url)
mkdirSync(dir, { recursive: true })
writeFileSync(new URL('brands.json', dir), JSON.stringify(out, null, 2))
console.log(`\n${out.length} brands → server/data/brands.json`)
