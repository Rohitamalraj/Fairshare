// Signed-in state on top of the wallet connection. "Connect" signs in with Solana (one wallet prompt that both
// connects and proves ownership); the server answers with a session token, kept per wallet on this phone.
import AsyncStorage from '@react-native-async-storage/async-storage'
import { getBase64Decoder } from '@solana/kit'
import { useQueryClient } from '@tanstack/react-query'
import React, { createContext, PropsWithChildren, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { useSeekerWallet } from '@/components/seeker-wallet-provider'
import { api, setSessionToken } from '@/lib/api'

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

  const signIn = useCallback(async () => {
    const c = await api.authNonce()
    let r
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
      if ((e as { code?: string })?.code === 'cancelled') return false
      throw e
    }
    const s = await api.authVerify({ address: r.address, signedMessage: b64(r.signedMessage), signature: b64(r.signature) })
    await AsyncStorage.setItem(KEY(s.wallet), s.token)
    setToken(s.token)
    setSessionToken(s.token, () => void forget(s.wallet))
    // Everything personal was fetched without a session; load it again.
    for (const key of ['basket', 'portfolio', 'history']) void qc.invalidateQueries({ queryKey: [key] })
    return true
  }, [address, forget, qc, wallet])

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
