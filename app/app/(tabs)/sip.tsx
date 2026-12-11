// My Fair SIP: weekly basket with this week's status per brand, plus what has been bought so far.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { router } from 'expo-router'
import React from 'react'
import { Alert, Linking, Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Attribution } from '@/components/attribution'
import { useSeekerWallet } from '@/components/seeker-wallet-provider'
import { Badge, Button, Card, ErrorNote, FadeIn, IconName, Ionicons, Loading, Pressy, Row, Section, Txt } from '@/components/ui'
import { colors, TAB_SPACE } from '@/constants/theme'
import { Logo, useMarket } from '@/components/market'
import { api, SipItem, SipStatus } from '@/lib/api'
import { enablePush, pushPermission } from '@/lib/push'
import { useSession } from '@/components/session-provider'
import { SignInCard } from '@/components/sign-in-card'

/** Fair-price alerts: asks for notification permission, registers this phone, then offers a test alert. */
function AlertsCard({ wallet }: { wallet: string }) {
  const perm = useQuery({ queryKey: ['push-perm'], queryFn: pushPermission })
  const qc = useQueryClient()
  const turnOn = useMutation({
    mutationFn: () => enablePush(wallet, true),
    onSuccess: (ok) => {
      void qc.invalidateQueries({ queryKey: ['push-perm'] })
      if (!ok) Alert.alert('Notifications are off', 'Allow notifications for Fairshare in Settings to get fair-price alerts.', [
        { text: 'Not now' },
        { text: 'Open Settings', onPress: () => void Linking.openSettings() },
      ])
    },
    onError: (e) => Alert.alert('Could not turn on alerts', String((e as Error).message ?? e)),
  })
  const test = useMutation({
    mutationFn: () => api.testPush(wallet),
    onError: (e) => Alert.alert('Test alert failed', String((e as Error).message ?? e)),
  })
  const on = perm.data === 'granted'
  return (
    <FadeIn style={{ gap: 12 }}>
      <Row
        icon={on ? 'notifications' : 'notifications-outline'}
        title={on ? 'Fair-price alerts on' : 'Get fair-price alerts'}
        subtitle={on ? 'We ping you when a brand in your plan is at a fair price.' : 'One tap when it’s a good moment to buy. No spam.'}
      />
      <View>
        {on ? (
          <Button kind="secondary" icon="paper-plane-outline" title={test.isSuccess ? 'Sent. Check your notifications' : 'Send a test alert'} loading={test.isPending} onPress={() => test.mutate()} />
        ) : (
          <Button icon="notifications-outline" title="Turn on alerts" loading={turnOn.isPending} onPress={() => turnOn.mutate()} />
        )}
      </View>
    </FadeIn>
  )
}

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

const STATUS: Record<SipStatus, { text: string; fg: string; bg: string; icon: IconName }> = {
  BUY_NOW: { text: 'Fair now', fg: colors.fair, bg: colors.fairBg, icon: 'flash' },
  WAIT: { text: 'Waiting for a fair price', fg: colors.caution, bg: colors.cautionBg, icon: 'time-outline' },
  BOUGHT: { text: 'Bought this week', fg: colors.fair, bg: colors.fairBg, icon: 'checkmark-circle' },
  MISSED: { text: 'Skipped this week', fg: colors.muted, bg: colors.tile, icon: 'remove-circle-outline' },
  NEXT_WEEK: { text: 'Starts next cycle', fg: colors.muted, bg: colors.tile, icon: 'time-outline' },
}

const localTime = (iso: string) =>
  new Date(iso).toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

export default function SipScreen() {
  const { account } = useSeekerWallet()
  const { signedIn } = useSession()
  const wallet = account?.address
  const qc = useQueryClient()
  const basket = useQuery({ queryKey: ['basket', wallet], queryFn: () => api.basket(wallet!), enabled: signedIn })
  const history = useQuery({ queryKey: ['history', wallet], queryFn: () => api.history(wallet!), enabled: signedIn })
  const remove = useMutation({
    mutationFn: (rwaId: string) => api.removeFromSip(wallet!, rwaId),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['basket'] }),
  })

  const b = basket.data
  const market = useMarket()
  const logoOf = (rwaId: string) => market.data?.brands.find((x) => x.rwaId === rwaId)?.logo
  const confirmRemove = (i: SipItem) =>
    Alert.alert(`Remove ${i.brand}?`, `Stop buying $${i.weeklyUsd} of ${i.brand} every week.`, [
      { text: 'Keep', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: () => remove.mutate(i.rwaId) },
    ])

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top']}>
      <ScrollView
        contentContainerStyle={s.content}
        refreshControl={
          <RefreshControl
            tintColor={colors.primaryDeep}
            refreshing={basket.isRefetching}
            onRefresh={() => {
              void basket.refetch()
              void history.refetch()
            }}
          />
        }
      >
        <FadeIn>
          <Txt v="h1">Fair SIP</Txt>
          <Txt v="muted">Your weekly plan, bought only at fair prices.</Txt>
        </FadeIn>

        {!signedIn || !wallet ? (
          <SignInCard title="Build a weekly habit" body="Plan weekly buys of the brands you use. Fairshare buys only when the price is fair, and you approve each one." />
        ) : basket.isLoading ? (
          <Loading text="Checking this week’s prices…" />
        ) : basket.isError ? (
          <ErrorNote message={(basket.error as Error).message} />
        ) : b ? (
          <>
            <Card index={0} tone={colors.primary} style={{ gap: 4 }}>
              <Txt v="label" style={{ color: colors.onPrimary, opacity: 0.7 }}>
                EVERY WEEK
              </Txt>
              <Txt v="display" style={{ color: colors.onPrimary }}>
                ${b.weeklyTotalUsd.toFixed(0)}
              </Txt>
              <Txt style={{ color: colors.onPrimary }}>
                {b.items.length} brand{b.items.length === 1 ? '' : 's'} · {DAYS[new Date(b.schedule.cycleStart).getDay()]}s at{' '}
                {new Date(b.schedule.cycleStart).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}
              </Txt>
              <View style={s.next}>
                <Ionicons name="calendar-outline" size={14} color={colors.onPrimary} />
                <Txt v="caption" style={{ color: colors.onPrimary, flex: 1 }}>
                  Next cycle {localTime(b.schedule.nextBuyAt)}
                </Txt>
                <Pressable onPress={() => router.push('/settings')} hitSlop={10} accessibilityRole="button">
                  <Txt v="caption" style={{ color: colors.onPrimary, textDecorationLine: 'underline', fontWeight: '700' }}>
                    Change day
                  </Txt>
                </Pressable>
              </View>
            </Card>

            <AlertsCard wallet={account.address} />

            {b.items.length === 0 ? (
              <Card index={1} style={s.empty}>
                <Txt v="h2" style={{ textAlign: 'center' }}>
                  Nothing in your plan yet
                </Txt>
                <Txt v="muted" style={{ textAlign: 'center' }}>
                  Snap or search a brand, then pick a weekly amount under “Buy … every week”.
                </Txt>
                <Button title="Snap a product" icon="scan" onPress={() => router.push('/snap')} style={{ alignSelf: 'stretch' }} />
              </Card>
            ) : (
              <>
                <Section title="This week" />
                {b.items.map((i, idx) => {
                  const st = STATUS[i.status]
                  const due = i.status === 'BUY_NOW' || i.status === 'WAIT' || i.status === 'MISSED'
                  const left = Math.max(0, i.weeklyUsd - i.boughtThisWeekUsd)
                  return (
                    <Card key={i.rwaId} index={idx + 1} style={i.status === 'BUY_NOW' ? { borderWidth: 2, borderColor: colors.fair } : undefined}>
                      <View style={s.itemHead}>
                        <Logo uri={logoOf(i.rwaId)} name={i.brand} />
                        <View style={{ flex: 1 }}>
                          <Txt v="title">{i.brand}</Txt>
                          <Txt v="caption">
                            ${i.weeklyUsd}/week{i.symbol ? ` · best token ${i.symbol}` : ''}
                          </Txt>
                        </View>
                        <Pressy onPress={() => confirmRemove(i)} hitSlop={12} style={s.remove} accessibilityLabel={`Remove ${i.brand}`}>
                          <Ionicons name="close" size={16} color={colors.muted} />
                        </Pressy>
                      </View>
                      <Badge text={st.text} fg={st.fg} bg={st.bg} icon={st.icon} />
                      {i.verdictText && i.status !== 'BOUGHT' ? <Txt v="caption">{i.verdictText}</Txt> : null}
                      {due && left > 0 ? (
                        <Button
                          title={i.status === 'BUY_NOW' ? `Buy $${left} now` : 'See verdict'}
                          kind={i.status === 'BUY_NOW' ? 'primary' : 'secondary'}
                          icon={i.status === 'BUY_NOW' ? 'flash' : undefined}
                          onPress={() => router.push({ pathname: '/verdict/[rwaId]', params: { rwaId: i.rwaId, amount: String(left) } })}
                        />
                      ) : null}
                    </Card>
                  )
                })}
              </>
            )}

            {history.data && history.data.holdings.length > 0 ? (
              <>
                <Section
                  title="Bought with Fairshare"
                  action={history.data.recent[0] ? 'Latest tx' : undefined}
                  onAction={() => void Linking.openURL(`https://solscan.io/tx/${history.data!.recent[0].txSig}`)}
                />
                {history.data.holdings.map((h, i) => (
                  <Row
                    key={h.mint}
                    index={i}
                    leading={<Logo uri={logoOf(h.rwaId)} name={h.symbol} />}
                    title={h.symbol}
                    subtitle={`by ${h.issuer} · ${h.buys} buy${h.buys === 1 ? '' : 's'}`}
                    right={
                      <View style={{ alignItems: 'flex-end' }}>
                        <Txt v="title">${h.usdIn.toFixed(2)}</Txt>
                        {h.qty ? <Txt v="caption">{h.qty.toPrecision(4)} shares</Txt> : null}
                      </View>
                    }
                  />
                ))}
              </>
            ) : null}

            <Txt v="caption" style={{ paddingTop: 4 }}>
              Each week Fairshare checks every tokenized version of your brands and marks a buy as fair only when the best one has low price
              impact. You approve every buy in your wallet; nothing is bought automatically. If a brand stays unfair for {b.schedule.windowHours} hours,
              that week is skipped. Not investment advice.
            </Txt>
            <Attribution />
          </>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  )
}

const s = StyleSheet.create({
  content: { padding: 16, gap: 12, paddingBottom: TAB_SPACE },
  empty: { alignItems: 'center', paddingVertical: 24, gap: 10 },
  bigIcon: { width: 60, height: 60, borderRadius: 30, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  next: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 6 },
  itemHead: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  remove: { width: 30, height: 30, borderRadius: 15, backgroundColor: colors.tile, alignItems: 'center', justifyContent: 'center' },
})
