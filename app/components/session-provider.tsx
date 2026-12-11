// Signed-in state on top of the wallet connection. "Connect" signs in with Solana (one wallet prompt that both
// connects and proves ownership); the server answers with a session token, kept per wallet on this phone.
import AsyncStorage from '@react-native-async-storage/async-storage'
import { getBase64Decoder } from '@solana/kit'
import { useQueryClient } from '@tanstack/react-query'
import React, { createContext, PropsWithChildren, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { useSeekerWallet } from '@/components/seeker-wallet-provider'
import { api, setSessionToken, type SignInChallenge } from '@/lib/api'

const KEY = (wallet: string) => `fairshare.session.${wallet}`
const b64 = (bytes: Uint8Array) => getBase64Decoder().decode(bytes)

type Session = {
  /** Wallet connected and a valid session token loaded. */
  signedIn: boolean
  /** Still reading the stored token after launch. */
  restoring: boolean
  /** Connects if needed and signs in. Resolves false if the user cancelled. */
  signIn: () => Promise<boolean>
  signOut: () => Promise<void>
}

const SessionContext = createContext<Session>({ signedIn: false, restoring: true, signIn: async () => false, signOut: async () => {} })
export const useSession = () => useContext(SessionContext)

export function SessionProvider({ children }: PropsWithChildren) {
  const wallet = useSeekerWallet()
  const address = wallet.account?.address
  const qc = useQueryClient()
  const [token, setToken] = useState<string | null>(null)
  const [restoring, setRestoring] = useState(true)

  const forget = useCallback(
    async (w?: string) => {
      setToken(null)
      setSessionToken(null)
      if (w) await AsyncStorage.removeItem(KEY(w)).catch(() => {})
    },
    [],
  )

  // Load the stored session whenever the connected wallet changes.
  useEffect(() => {
    let live = true
    setRestoring(true)
    void (async () => {
      const t = address ? await AsyncStorage.getItem(KEY(address)).catch(() => null) : null
      if (!live) return
      setToken(t)
      setSessionToken(t, () => void forget(address)) // server said 401: drop the stale token
      setRestoring(false)
    })()
    return () => {
      live = false
    }
  }, [address, forget])

  const signInByMessage = useCallback(
    async (c: SignInChallenge) => {
      let acct = wallet.account
      try {
        if (!acct) acct = await wallet.connect()
      } catch (e) {
        console.warn('[signIn] plain connect failed', (e as { code?: string })?.code, (e as Error)?.message)
        if ((e as { code?: string })?.code === 'cancelled') return null
        throw e
      }
      const uri = wallet.identity.uri
      const domain = c.domain ?? new URL(uri).host
      const text = [
        `${domain} wants you to sign in with your Solana account:`,
        acct.address,
        '',
        c.statement,
        '',
        `URI: ${uri}`,
        'Version: 1',
        `Chain ID: ${wallet.chain.replace(/^solana:/, '')}`,
        `Nonce: ${c.nonce}`,
        `Issued At: ${c.issuedAt}`,
        `Expiration Time: ${c.expirationTime}`,
      ].join('\n')
      const message = new TextEncoder().encode(text)
      let signed: Uint8Array
      try {
        signed = await wallet.signMessages(message, acct.address)
      } catch (e) {
        if ((e as { code?: string })?.code === 'cancelled') return null
        throw e
      }
      // Wallets return either the bare 64-byte signature or message+signature.
      const signature = signed.length === 64 ? signed : signed.slice(signed.length - 64)
      return { address: acct.address, signedMessage: message, signature }
    },
    [wallet],
  )

  const signIn = useCallback(async () => {
    const c = await api.authNonce()
    let r: { address: string; signedMessage: Uint8Array; signature: Uint8Array } | null
    try {
      r = await wallet.signIn({
        ...(address ? { address } : {}),
        ...(c.domain ? { domain: c.domain } : {}),
        statement: c.statement,
        nonce: c.nonce,
        issuedAt: c.issuedAt,
        expirationTime: c.expirationTime,
        uri: wallet.identity.uri,
        chainId: wallet.chain,
        version: '1',
      })
    } catch (e) {
      const code = (e as { code?: string })?.code
      if (code === 'cancelled') return false
      if (code !== 'authorization-declined') throw e
      // Some wallets (Solflare among them) reject the combined connect+sign-in request.
      // Fall back to a plain connect, then sign the same Sign-In-With-Solana text as a message.
      r = await signInByMessage(c)
      if (!r) return false
    }
    const s = await api.authVerify({ address: r.address, signedMessage: b64(r.signedMessage), signature: b64(r.signature) })
    await AsyncStorage.setItem(KEY(s.wallet), s.token)
    setToken(s.token)
    setSessionToken(s.token, () => void forget(s.wallet))
    // Everything personal was fetched without a session; load it again.
    for (const key of ['basket', 'portfolio', 'history']) void qc.invalidateQueries({ queryKey: [key] })
    return true
  }, [address, forget, qc, signInByMessage, wallet])

  const signOut = useCallback(async () => {
    await api.signOut().catch(() => {})
    await forget(address)
    await wallet.disconnect()
    qc.removeQueries({ queryKey: ['basket'] })
    qc.removeQueries({ queryKey: ['portfolio'] })
  }, [address, forget, qc, wallet])

  const value = useMemo(() => ({ signedIn: !!address && !!token, restoring, signIn, signOut }), [address, token, restoring, signIn, signOut])
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>
}
