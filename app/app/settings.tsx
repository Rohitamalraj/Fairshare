// Settings: Fair SIP schedule, alerts, wallet, the plain-language risks, and about.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import Constants from 'expo-constants'
import { router } from 'expo-router'
import React from 'react'
import { Alert, Linking, ScrollView, Share, StyleSheet, View } from 'react-native'
import { useSeekerWallet } from '@/components/seeker-wallet-provider'
import { useSession } from '@/components/session-provider'
import { SignInCard } from '@/components/sign-in-card'
import { Card, Ionicons, Pills, Pressy, Row, Txt } from '@/components/ui'
import { colors, radius } from '@/constants/theme'
import { RISKS } from '@/constants/legal'
import { api } from '@/lib/api'
import { enablePush, pushPermission } from '@/lib/push'

// US market days, and times (UTC) that sit inside regular US trading hours in both summer and winter.
const DAYS = [
  { value: 1, label: 'Mon' },
  { value: 2, label: 'Tue' },
  { value: 3, label: 'Wed' },
  { value: 4, label: 'Thu' },
  { value: 5, label: 'Fri' },
]
const TIMES_UTC = ['15:00', '16:30', '18:00', '19:30']
const localLabel = (utc: string) => {
  const [h, m] = utc.split(':').map(Number)
  const d = new Date()
  d.setUTCHours(h, m, 0, 0)
  return d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
}

export default function SettingsScreen() {
  const { account } = useSeekerWallet()
  const { signedIn, signOut } = useSession()
  const wallet = account?.address
  const qc = useQueryClient()
  const basket = useQuery({ queryKey: ['basket', wallet], queryFn: () => api.basket(wallet!), enabled: signedIn })
  const perm = useQuery({ queryKey: ['push-perm'], queryFn: pushPermission })
  const schedule = useMutation({
    mutationFn: (v: { dow: number; time: string }) => api.setSchedule(v.dow, v.time),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['basket'] }),
    onError: (e) => Alert.alert('Could not save', (e as Error).message),
  })
  const alerts = useMutation({
    mutationFn: () => enablePush(wallet!, true),
    onSuccess: (ok) => {
      void qc.invalidateQueries({ queryKey: ['push-perm'] })
      if (!ok) void Linking.openSettings()
    },
  })

  const sch = basket.data?.schedule
  const dow = schedule.variables?.dow ?? sch?.buyDow
  const time = schedule.variables?.time ?? sch?.buyTimeUtc
  const version = Constants.expoConfig?.version ?? '1.0.0'

  return (
    <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={s.content}>
      {!signedIn ? (
        <SignInCard body="Sign in to change your weekly schedule and alerts." />
      ) : (
        <>
          <Group title="Weekly Fair SIP">
            <Card style={{ gap: 12 }}>
              <Txt v="muted">Pick when your weekly check starts. Times are during US market hours, when prices are fairest.</Txt>
              <Txt v="label">DAY</Txt>
              <Pills options={DAYS} value={dow ?? -1} onChange={(d) => time && schedule.mutate({ dow: d, time })} />
              <Txt v="label">TIME (YOUR CLOCK)</Txt>
              <Pills
                options={TIMES_UTC.map((t) => ({ value: t, label: localLabel(t) }))}
                value={time ?? ''}
                onChange={(t) => dow != null && schedule.mutate({ dow, time: t })}
              />
              {sch ? (
                <Txt v="caption">
                  {schedule.isPending ? 'Saving…' : `Next check ${new Date(sch.nextBuyAt).toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}. We keep checking for ${sch.windowHours} hours.`}
                </Txt>
              ) : null}
            </Card>
          </Group>

          <Group title="Alerts">
              <Row
                icon={perm.data === 'granted' ? 'notifications' : 'notifications-off-outline'}
                title={perm.data === 'granted' ? 'Fair-price alerts on' : 'Fair-price alerts off'}
                subtitle={perm.data === 'granted' ? 'Plus a receipt after every buy and sale.' : 'Turn on to hear when a brand in your plan is at a fair price.'}
                onPress={() => (perm.data === 'granted' ? void Linking.openSettings() : alerts.mutate())}
                chevron
              />
          </Group>

          <Group title="Wallet">
              <Row
                icon="wallet-outline"
                title={wallet ? `${wallet.slice(0, 6)}…${wallet.slice(-6)}` : ''}
                subtitle="Signed in. Tap to share or copy the address."
                onPress={() => wallet && void Share.share({ message: wallet }).catch(() => {})}
              />
              <Pressy
                onPress={() =>
                  Alert.alert('Sign out?', 'You can sign back in any time. Your Fair SIP is kept.', [
                    { text: 'Cancel', style: 'cancel' },
                    { text: 'Sign out', style: 'destructive', onPress: () => void signOut().then(() => router.back()) },
                  ])
                }
                style={s.danger}
              >
                <Ionicons name="log-out-outline" size={18} color={colors.avoid} />
                <Txt style={{ color: colors.avoid }}>Sign out and disconnect</Txt>
              </Pressy>
          </Group>
        </>
      )}

      <Group title="Before you invest">
        <Card style={{ gap: 14 }}>
          {RISKS.map((r) => (
            <View key={r.title} style={{ gap: 4 }}>
              <Txt v="title">{r.title}</Txt>
              <Txt v="muted">{r.body}</Txt>
            </View>
          ))}
        </Card>
      </Group>

      <Group title="About">
          <Row icon="information-circle-outline" title="Fairshare" subtitle={`Version ${version} · Solana mainnet`} />
          <Row icon="pulse" title="Market data" subtitle="Powered by Coingecko API" onPress={() => void Linking.openURL('https://www.coingecko.com/en/api/?utm_source=fairshare&utm_medium=referral')} chevron />
          <Row icon="swap-horizontal" title="Swaps" subtitle="Routed by Jupiter" onPress={() => void Linking.openURL('https://jup.ag')} chevron />
          <Row icon="refresh" title="Show the welcome again" onPress={() => router.push('/welcome')} chevron />
      </Group>
    </ScrollView>
  )
}

const Group = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <View style={{ gap: 8 }}>
    <Txt v="h2">{title}</Txt>
    {children}
  </View>
)

const s = StyleSheet.create({
  content: { padding: 16, gap: 18, paddingBottom: 48 },
  danger: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12, paddingHorizontal: 4, borderRadius: radius.md },
})
