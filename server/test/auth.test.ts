import { strict as assert } from 'node:assert'
import { generateKeyPairSync, sign } from 'node:crypto'
import { test } from 'node:test'
import { base58Decode, issueNonce, sessionWallet, signOut, verifySignIn } from '../src/services/auth.js'

const B58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'
function b58(buf: Buffer) {
  let n = BigInt('0x' + (buf.toString('hex') || '0'))
  let s = ''
  while (n > 0n) {
    s = B58[Number(n % 58n)] + s
    n /= 58n
  }
  for (const byte of buf) {
    if (byte !== 0) break
    s = '1' + s
  }
  return s
}

/** A wallet: ed25519 keypair plus its base58 address, like a Solana wallet. */
function wallet() {
  const { publicKey, privateKey } = generateKeyPairSync('ed25519')
  const raw = publicKey.export({ format: 'der', type: 'spki' }).subarray(-32)
  return { address: b58(raw), privateKey }
}

/** The SIWS text a wallet builds (EIP-4361 style) from the payload the app sends. */
function siws(address: string, n: ReturnType<typeof issueNonce>, domain = 'app.example.com') {
  return [
    `${domain} wants you to sign in with your Solana account:`,
    address,
    '',
    n.statement,
    '',
    'Version: 1',
    `Nonce: ${n.nonce}`,
    `Issued At: ${n.issuedAt}`,
    `Expiration Time: ${n.expirationTime}`,
  ].join('\n')
}

function signed(w: ReturnType<typeof wallet>, text: string) {
  const msg = Buffer.from(text, 'utf8')
  return { address: w.address, signedMessage: msg.toString('base64'), signature: sign(null, msg, w.privateKey).toString('base64') }
}

test('base58 round trip matches a known Solana address length', () => {
  const w = wallet()
  assert.equal(base58Decode(w.address).length, 32)
})

test('a valid sign-in issues a session that resolves to the wallet', () => {
  const w = wallet()
  const s = verifySignIn(signed(w, siws(w.address, issueNonce())))
  assert.equal(s.wallet, w.address)
  assert.equal(sessionWallet(`Bearer ${s.token}`), w.address)
  signOut(`Bearer ${s.token}`)
  assert.equal(sessionWallet(`Bearer ${s.token}`), null)
})

test('a nonce works once only', () => {
  const w = wallet()
  const body = signed(w, siws(w.address, issueNonce()))
  verifySignIn(body)
  assert.throws(() => verifySignIn(body), /expired or already used/)
})

test('a signature from another wallet is rejected', () => {
  const w = wallet()
  const other = wallet()
  const body = signed(other, siws(w.address, issueNonce()))
  assert.throws(() => verifySignIn({ ...body, address: w.address }), /does not match/)
})

test('an edited message is rejected', () => {
  const w = wallet()
  const body = signed(w, siws(w.address, issueNonce()))
  const tampered = Buffer.from(Buffer.from(body.signedMessage, 'base64').toString('utf8').replace('Version: 1', 'Version: 2')).toString('base64')
  assert.throws(() => verifySignIn({ ...body, signedMessage: tampered }), /does not match/)
})

test('a nonce we never issued is rejected', () => {
  const w = wallet()
  const fake = { ...issueNonce(), nonce: 'deadbeefdeadbeefdeadbeef' }
  assert.throws(() => verifySignIn(signed(w, siws(w.address, fake))), /expired or already used/)
})

test('garbage tokens resolve to no wallet', () => {
  assert.equal(sessionWallet(undefined), null)
  assert.equal(sessionWallet('Bearer nope'), null)
  assert.equal(sessionWallet('Basic abc'), null)
})
