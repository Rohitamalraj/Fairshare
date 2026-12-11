// Sign-In With Solana sessions. The app asks for a one-time nonce, the wallet signs a SIWS message containing it,
// and the server checks the ed25519 signature against the wallet address before issuing a session token.
// Only a SHA-256 of each token is stored; the plaintext lives on the phone.
import { createHash, createPublicKey, randomBytes, verify } from 'node:crypto'
import { db } from '../db.js'

db.exec(`
CREATE TABLE IF NOT EXISTS auth_nonces (nonce TEXT PRIMARY KEY, created_at INTEGER NOT NULL, used INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS sessions (token_hash TEXT PRIMARY KEY, wallet TEXT NOT NULL, created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL);
`)

const NONCE_TTL_MS = 10 * 60_000
const SESSION_TTL_MS = 30 * 24 * 3600_000
// When set (on the hosted API), the signed message must name this domain, so a signature made for another site can't be replayed here.
const APP_DOMAIN = process.env.APP_DOMAIN?.trim() || null

export class AuthError extends Error {
  constructor(message: string, public status: 400 | 401 = 401) {
    super(message)
  }
}

const B58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'
export function base58Decode(s: string): Buffer {
  let n = 0n
  for (const ch of s) {
    const i = B58.indexOf(ch)
    if (i < 0) throw new AuthError('wallet is not base58', 400)
    n = n * 58n + BigInt(i)
  }
  const bytes: number[] = []
  while (n > 0n) {
    bytes.unshift(Number(n & 0xffn))
    n >>= 8n
  }
  for (const ch of s) {
    if (ch !== '1') break
    bytes.unshift(0)
  }
  return Buffer.from(bytes)
}

const ED25519_SPKI_PREFIX = Buffer.from('302a300506032b6570032100', 'hex')
export function verifyEd25519(wallet: string, message: Buffer, signature: Buffer): boolean {
  const pub = base58Decode(wallet)
  if (pub.length !== 32 || signature.length !== 64) return false
  const key = createPublicKey({ key: Buffer.concat([ED25519_SPKI_PREFIX, pub]), format: 'der', type: 'spki' })
  return verify(null, message, key, signature)
}

const sha = (s: string) => createHash('sha256').update(s).digest('hex')

export function issueNonce() {
  const now = Date.now()
  db.prepare('DELETE FROM auth_nonces WHERE created_at < ?').run(now - NONCE_TTL_MS)
  const nonce = randomBytes(12).toString('hex')
  db.prepare('INSERT INTO auth_nonces (nonce, created_at) VALUES (?, ?)').run(nonce, now)
  return {
    nonce,
    statement: 'Sign in to Fairshare. This only proves you own this wallet; it costs nothing and moves no funds.',
    issuedAt: new Date(now).toISOString(),
    expirationTime: new Date(now + NONCE_TTL_MS).toISOString(),
    ...(APP_DOMAIN ? { domain: APP_DOMAIN } : {}),
  }
}

/** Checks a SIWS result: signature by the wallet, our unused nonce, not expired, right domain. */
export function verifySignIn(body: { address?: unknown; signedMessage?: unknown; signature?: unknown }) {
  const { address } = body
  if (typeof address !== 'string' || !/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(address)) throw new AuthError('address must be a Solana address', 400)
  if (typeof body.signedMessage !== 'string' || typeof body.signature !== 'string') throw new AuthError('signedMessage and signature are required', 400)
  const message = Buffer.from(body.signedMessage, 'base64')
  const signature = Buffer.from(body.signature, 'base64')
  if (!verifyEd25519(address, message, signature)) throw new AuthError('signature does not match this wallet')

  const text = message.toString('utf8')
  const lines = text.split('\n')
  if (!lines.some((l) => l.trim() === address)) throw new AuthError('signed message is for a different wallet')
  if (APP_DOMAIN && !lines[0]?.startsWith(`${APP_DOMAIN} wants you to sign in`)) throw new AuthError('signed message is for a different site')
  const field = (name: string) => lines.find((l) => l.startsWith(`${name}: `))?.slice(name.length + 2).trim()
  const nonce = field('Nonce')
  if (!nonce) throw new AuthError('signed message has no nonce')
  const exp = field('Expiration Time')
  if (exp && Date.parse(exp) < Date.now()) throw new AuthError('sign-in expired, try again')

  // Single use: the UPDATE only succeeds once, and only for a fresh nonce we issued.
  const used = db.prepare('UPDATE auth_nonces SET used = 1 WHERE nonce = ? AND used = 0 AND created_at >= ?').run(nonce, Date.now() - NONCE_TTL_MS)
  if (used.changes !== 1) throw new AuthError('sign-in request expired or already used, try again')

  const token = randomBytes(32).toString('base64url')
  const now = Date.now()
  db.prepare('DELETE FROM sessions WHERE expires_at < ?').run(now)
  db.prepare('INSERT INTO sessions (token_hash, wallet, created_at, expires_at) VALUES (?, ?, ?, ?)').run(sha(token), address, now, now + SESSION_TTL_MS)
  return { token, wallet: address, expiresAt: new Date(now + SESSION_TTL_MS).toISOString() }
}

/** Wallet for a bearer token, or null. */
export function sessionWallet(authorization: string | undefined): string | null {
  const m = authorization?.match(/^Bearer\s+(\S+)$/i)
  if (!m) return null
  const row = db.prepare('SELECT wallet FROM sessions WHERE token_hash = ? AND expires_at > ?').get(sha(m[1]), Date.now()) as { wallet: string } | undefined
  return row?.wallet ?? null
}

export function signOut(authorization: string | undefined) {
  const m = authorization?.match(/^Bearer\s+(\S+)$/i)
  if (m) db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(sha(m[1]))
}
