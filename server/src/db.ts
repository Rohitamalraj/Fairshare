// SQLite via Node's built-in node:sqlite (no native dependency). Schema follows brief section 17.
import { DatabaseSync } from 'node:sqlite'

export const db = new DatabaseSync(process.env.DATABASE_PATH?.trim() || './fairshare.db')
db.exec(`
PRAGMA journal_mode = WAL;
CREATE TABLE IF NOT EXISTS users (
  wallet TEXT PRIMARY KEY,
  push_token TEXT,
  buy_dow INTEGER NOT NULL DEFAULT 2,           -- 0=Sun; default Tuesday
  buy_time_utc TEXT NOT NULL DEFAULT '15:00',   -- 20:30 IST, inside US market hours
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS basket_items (
  id INTEGER PRIMARY KEY,
  wallet TEXT NOT NULL REFERENCES users(wallet),
  rwa_id TEXT NOT NULL,
  brand TEXT NOT NULL,
  weekly_usd REAL NOT NULL,
  active INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL,
  UNIQUE (wallet, rwa_id)
);
CREATE TABLE IF NOT EXISTS buys (
  id INTEGER PRIMARY KEY,
  wallet TEXT NOT NULL, rwa_id TEXT, mint TEXT NOT NULL, issuer TEXT, symbol TEXT,
  usd_in REAL NOT NULL, qty_ui REAL,
  exec_price REAL, ref_price REAL,
  method TEXT NOT NULL DEFAULT 'swap',
  tx_sig TEXT UNIQUE, status TEXT NOT NULL,     -- pending | confirmed | failed
  created_at INTEGER NOT NULL
);
`)

// Migrations for databases created before these columns existed.
const cols = (table: string) => (db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[]).map((c) => c.name)
// side: 'buy' (usd_in = USDC spent, qty_ui = tokens received) or 'sell' (usd_in = USDC received, qty_ui = tokens sold)
if (!cols('buys').includes('side')) db.exec("ALTER TABLE buys ADD COLUMN side TEXT NOT NULL DEFAULT 'buy'")
