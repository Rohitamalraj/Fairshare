// Shown where personal data needs a signed-in wallet. One wallet prompt connects (if needed) and signs in.
import React, { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { useSeekerWallet } from '@/components/seeker-wallet-provider'
import { useSession } from '@/components/session-provider'
import { Button, Ionicons, Txt } from '@/components/ui'
import { colors, radius } from '@/constants/theme'
import { walletMessage } from '@/lib/trade'

export function SignInCard({ title, body }: { title?: string; body: string }) {
  const { account } = useSeekerWallet()
  const { signIn } = useSession()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function go() {
    setBusy(true)
    setError(null)
    try {
      await signIn()
    } catch (e) {
      setError(walletMessage(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <View style={s.card}>
      <View style={s.icon}>
        <Ionicons name={account ? 'finger-print' : 'wallet'} size={22} color={colors.ink} />
      </View>
      <Txt v="h2">{title ?? (account ? 'Sign in with your wallet' : 'Connect your wallet')}</Txt>
      <Txt v="muted">{body}</Txt>
      <Button title={account ? 'Sign in' : 'Connect wallet'} icon={account ? 'shield-checkmark' : 'wallet-outline'} loading={busy} onPress={() => void go()} />
      <Txt v="caption">Signing in proves the wallet is yours. It's free and moves no funds.</Txt>
      {error ? <Txt style={{ color: colors.avoid }}>{error}</Txt> : null}
    </View>
  )
}

const s = StyleSheet.create({
  card: { backgroundColor: colors.raised, borderWidth: 1, borderColor: '#2A2F17', borderRadius: radius.xl, padding: 20, gap: 10 },
  icon: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.lime, alignItems: 'center', justifyContent: 'center' },
})
