// Shared by buying and selling: sign the server-built swap in the wallet, then poll until Solana confirms.
import { getBase64Encoder } from '@solana/kit'
import { api, OrderStatus } from '@/lib/api'

/**
 * Maps a wallet failure to what the user should read, using Seeker Connect error codes.
 * `null` means say nothing: the user cancelled, which is a normal outcome.
 */
export function walletMessage(e: unknown, afterSend = false): string | null {
  const code = (e as { code?: string })?.code
  const m = (e as Error)?.message ?? String(e)
  if (code === 'cancelled') return null
  // After signAndSend the swap may still have landed; never invite an immediate retry.
  if (code === 'session-closed' && afterSend)
    return 'The wallet closed before replying, so your trade may still have gone through. Check Portfolio or your wallet before trying again.'
  if (code === 'authorization-declined' || code === 'request-declined' || /declin|reject/i.test(m)) return 'You declined in the wallet. Nothing was traded.'
  if (code === 'association-failed') return 'Couldn’t reach your wallet. Open it once, then try again.'
  if (/no wallet|not found|ActivityNotFound/i.test(m)) return 'No wallet app found. Install or open your wallet, then try again.'
  return m
}

export const QUOTE_MAX_AGE_MS = 30_000 // older quotes are rebuilt before signing

export type SignResult = { kind: 'cancelled' } | { kind: 'error'; message: string } | { kind: 'sent'; sig: string }

export async function signSwap(signAndSend: (tx: Uint8Array) => Promise<string>, swapTransaction: string): Promise<SignResult> {
  try {
    return { kind: 'sent', sig: await signAndSend(new Uint8Array(getBase64Encoder().encode(swapTransaction))) }
  } catch (e) {
    const message = walletMessage(e, true)
    return message ? { kind: 'error', message } : { kind: 'cancelled' }
  }
}

/** Polls every 2 s for up to a minute. The server records the trade with real amounts read from chain. */
export async function waitForConfirm(o: { signature: string; wallet: string; mint: string; amountUsd: number; side: 'buy' | 'sell' }): Promise<OrderStatus | null> {
  for (let i = 0; i < 30; i++) {
    await new Promise((r) => setTimeout(r, 2000))
    try {
      const st = await api.orderStatus(o)
      if (st.status !== 'PENDING') return st
    } catch {}
  }
  return null
}

export const fmtTokens = (x: number) => (x >= 1 ? x.toFixed(4) : x.toPrecision(4))
