// Push notifications sent straight to Firebase Cloud Messaging (HTTP v1) with a service-account key.
// No SDK: the OAuth token is a self-signed RS256 JWT exchanged at Google's token endpoint.
import { createSign } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { db } from '../db.js'

type ServiceAccount = { project_id: string; client_email: string; private_key: string }

const SA_PATH = process.env.FIREBASE_SERVICE_ACCOUNT?.trim() || './firebase-service-account.json'
let sa: ServiceAccount | null = null
try {
  // On a host, paste the key as FIREBASE_SERVICE_ACCOUNT_JSON (raw JSON or base64); locally, use the file.
  const inline = process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim()
  if (inline) sa = JSON.parse(inline.startsWith('{') ? inline : Buffer.from(inline, 'base64').toString('utf8'))
  else if (existsSync(SA_PATH)) sa = JSON.parse(readFileSync(SA_PATH, 'utf8'))
} catch {
  sa = null
}
export const pushConfigured = () => !!sa

db.exec(`
CREATE TABLE IF NOT EXISTS push_log (
  wallet TEXT NOT NULL, kind TEXT NOT NULL, ref TEXT NOT NULL, sent_at INTEGER NOT NULL,
  PRIMARY KEY (wallet, kind, ref)
);`)

const b64url = (b: Buffer | string) => Buffer.from(b).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_')

let access: { token: string; exp: number } | null = null
async function accessToken(): Promise<string> {
  if (!sa) throw new Error('push not configured')
  if (access && Date.now() < access.exp - 60_000) return access.token
  const now = Math.floor(Date.now() / 1000)
  const head = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }))
  const claim = b64url(
    JSON.stringify({ iss: sa.client_email, scope: 'https://www.googleapis.com/auth/firebase.messaging', aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600 }),
  )
  const sig = b64url(createSign('RSA-SHA256').update(`${head}.${claim}`).sign(sa.private_key))
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${head}.${claim}.${sig}` }),
    signal: AbortSignal.timeout(15_000),
  })
  const j: any = await r.json().catch(() => ({}))
  if (!r.ok || !j.access_token) throw new Error(`google oauth ${r.status}`)
  access = { token: j.access_token, exp: Date.now() + Number(j.expires_in ?? 3600) * 1000 }
  return access.token
}

export type PushMessage = { title: string; body: string; data?: Record<string, string> }

/** Sends one notification. Returns false (and forgets the token) if Firebase says the device is gone. */
export async function sendPush(wallet: string, msg: PushMessage): Promise<boolean> {
  const row = db.prepare('SELECT push_token FROM users WHERE wallet = ?').get(wallet) as { push_token: string | null } | undefined
  const token = row?.push_token
  if (!sa || !token) return false
  const r = await fetch(`https://fcm.googleapis.com/v1/projects/${sa.project_id}/messages:send`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${await accessToken()}` },
    body: JSON.stringify({
      message: {
        token,
        notification: { title: msg.title, body: msg.body },
        data: msg.data ?? {},
        android: { priority: 'HIGH', notification: { channel_id: 'fair-sip', color: '#0F0F10' } },
      },
    }),
    signal: AbortSignal.timeout(15_000),
  })
  if (r.ok) return true
  const text = await r.text()
  if (r.status === 404 || /UNREGISTERED|INVALID_ARGUMENT.*token/i.test(text)) {
    db.prepare('UPDATE users SET push_token = NULL WHERE wallet = ?').run(wallet)
    return false
  }
  throw new Error(`fcm ${r.status}`)
}

/** Sends at most once per (wallet, kind, ref): e.g. one "fair now" alert per brand per weekly cycle. */
export async function sendOnce(wallet: string, kind: string, ref: string, msg: PushMessage): Promise<boolean> {
  const done = db.prepare('SELECT 1 FROM push_log WHERE wallet = ? AND kind = ? AND ref = ?').get(wallet, kind, ref)
  if (done) return false
  const ok = await sendPush(wallet, msg)
  if (ok) db.prepare('INSERT OR IGNORE INTO push_log (wallet, kind, ref, sent_at) VALUES (?, ?, ?, ?)').run(wallet, kind, ref, Date.now())
  return ok
}

export function registerPushToken(wallet: string, token: unknown) {
  if (typeof token !== 'string' || token.length < 20 || token.length > 4096) throw new Error('invalid push token')
  db.prepare('INSERT OR IGNORE INTO users (wallet, created_at) VALUES (?, ?)').run(wallet, Date.now())
  db.prepare('UPDATE users SET push_token = ? WHERE wallet = ?').run(token, wallet)
}
