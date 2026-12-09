// My Fair SIP: weekly basket with this week's status per brand, plus what has been bought so far.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { router } from 'expo-router'
import React from 'react'
import { ActivityIndicator, Alert, Linking, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native'
import { Attribution } from '@/components/attribution'
import { useSeekerWallet } from '@/components/seeker-wallet-provider'
import { colors } from '@/constants/theme'
import { api, SipItem, SipStatus } from '@/lib/api'

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

const STATUS: Record<SipStatus, { text: string; fg: string; bg: string }> = {
  BUY_NOW: { text: 'Fair now · buy', fg: colors.fair, bg: colors.fairBg },
  WAIT: { text: 'Waiting for a fair price', fg: colors.caution, bg: colors.cautionBg },
  BOUGHT: { text: '✓ Bought this week', fg: colors.fair, bg: colors.fairBg },
  MISSED: { text: 'Skipped this week', fg: colors.muted, bg: colors.border },
}

const localTime = (iso: string) =>
  new Date(iso).toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

export default function SipScreen() {
  const { account, connect } = useSeekerWallet()
  const wallet = account?.address
  const qc = useQueryClient()
  const basket = useQuery({ queryKey: ['basket', wallet], queryFn: () => api.basket(wallet!), enabled: !!wallet })
  const history = useQuery({ queryKey: ['history', wallet], queryFn: () => api.history(wallet!), enabled: !!wallet })
  const remove = useMutation({
    mutationFn: (rwaId: string) => api.removeFromSip(wallet!, rwaId),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['basket'] }),
  })

  if (!wallet)
    return (
      <View style={[s.content, { flex: 1, justifyContent: 'center', backgroundColor: colors.bg }]}>
        <Text style={s.h1}>Your weekly Fair SIP</Text>
        <Text style={s.muted}>Connect your wallet to build a weekly plan of the brands you use.</Text>
        <Pressable style={s.primary} onPress={() => void connect().catch(() => {})}>
          <Text style={s.primaryText}>Connect wallet</Text>
        </Pressable>
      </View>
    )

  const b = basket.data
  const confirmRemove = (i: SipItem) =>
    Alert.alert(`Remove ${i.brand}?`, `Stop buying $${i.weeklyUsd} of ${i.brand} every week.`, [
      { text: 'Keep', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: () => remove.mutate(i.rwaId) },
    ])

  return (
    <ScrollView
      style={{ backgroundColor: colors.bg }}
      contentContainerStyle={s.content}
      refreshControl={
        <RefreshControl
          refreshing={basket.isRefetching}
          onRefresh={() => {
            void basket.refetch()
            void history.refetch()
          }}
        />
      }
    >
      {basket.isLoading ? (
        <View style={{ padding: 32, alignItems: 'center', gap: 8 }}>
          <ActivityIndicator />
          <Text style={s.muted}>Checking this week’s prices…</Text>
        </View>
      ) : basket.isError ? (
        <Text style={{ color: colors.avoid }}>{(basket.error as Error).message} Pull down to try again.</Text>
      ) : b ? (
        <>
          <View style={s.summary}>
            <Text style={s.big}>${b.weeklyTotalUsd.toFixed(0)}/week</Text>
            <Text style={s.summaryText}>
              {b.items.length} brand{b.items.length === 1 ? '' : 's'} · buys every {DAYS[b.schedule.buyDow]} at{' '}
              {new Date(b.schedule.cycleStart).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}
            </Text>
            <Text style={s.summaryText}>Next cycle starts {localTime(b.schedule.nextBuyAt)}</Text>
          </View>

          {b.items.length === 0 ? (
            <View style={s.card}>
              <Text style={s.h2}>Nothing in your plan yet</Text>
              <Text style={s.muted}>Snap or search a brand, then tap a weekly amount under “Buy … every week”.</Text>
              <Pressable style={s.primary} onPress={() => router.push('/snap')}>
                <Text style={s.primaryText}>Snap a product</Text>
              </Pressable>
            </View>
          ) : (
            b.items.map((i) => {
              const st = STATUS[i.status]
              const due = i.status === 'BUY_NOW' || i.status === 'WAIT' || i.status === 'MISSED'
              const left = Math.max(0, i.weeklyUsd - i.boughtThisWeekUsd)
              return (
                <View key={i.rwaId} style={[s.card, i.status === 'BUY_NOW' && { borderColor: colors.fair, borderWidth: 2 }]}>
                  <View style={s.cardHead}>
                    <View style={{ flex: 1 }}>
                      <Text style={s.h2}>{i.brand}</Text>
                      <Text style={s.muted}>
                        ${i.weeklyUsd}/week{i.symbol ? ` · best token now ${i.symbol}` : ''}
                      </Text>
                    </View>
                    <Pressable onPress={() => confirmRemove(i)} hitSlop={12} accessibilityLabel={`Remove ${i.brand}`}>
                      <Text style={s.remove}>✕</Text>
                    </Pressable>
                  </View>
                  <View style={[s.badge, { backgroundColor: st.bg }]}>
                    <Text style={[s.badgeText, { color: st.fg }]}>{st.text}</Text>
                  </View>
                  {i.verdictText && i.status !== 'BOUGHT' ? <Text style={s.small}>{i.verdictText}</Text> : null}
                  {due && left > 0 ? (
                    <Pressable
                      style={i.status === 'BUY_NOW' ? s.primary : s.secondary}
                      onPress={() => router.push({ pathname: '/verdict/[rwaId]', params: { rwaId: i.rwaId, amount: String(left) } })}
                    >
                      <Text style={i.status === 'BUY_NOW' ? s.primaryText : s.secondaryText}>
                        {i.status === 'BUY_NOW' ? `Buy $${left} now` : 'See verdict'}
                      </Text>
                    </Pressable>
                  ) : null}
                </View>
              )
            })
          )}

          {history.data && history.data.holdings.length > 0 ? (
            <>
              <Text style={s.section}>Bought with Fairshare</Text>
              {history.data.holdings.map((h) => (
                <View key={h.mint} style={[s.card, s.cardHead]}>
                  <View style={{ flex: 1 }}>
                    <Text style={s.h2}>{h.symbol}</Text>
                    <Text style={s.muted}>
                      by {h.issuer} · {h.buys} buy{h.buys === 1 ? '' : 's'}
                    </Text>
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    <Text style={s.h2}>${h.usdIn.toFixed(2)}</Text>
                    {h.qty ? <Text style={s.muted}>{h.qty.toPrecision(4)} shares</Text> : null}
                  </View>
                </View>
              ))}
              {history.data.recent[0] ? (
                <Text style={s.link} onPress={() => Linking.openURL(`https://solscan.io/tx/${history.data!.recent[0].txSig}`)}>
                  Latest transaction on Solscan ›
                </Text>
              ) : null}
            </>
          ) : null}

          <Text style={s.small}>
            Each week Fairshare checks every tokenized version of your brands and marks a buy as fair only when the best one has low price
            impact. You approve every buy in your wallet; nothing is bought automatically. If a brand stays unfair for {b.schedule.windowHours}
            hours, that week is skipped. Not investment advice.
          </Text>
          <Attribution />
        </>
      ) : null}
    </ScrollView>
  )
}

const s = StyleSheet.create({
  content: { padding: 16, gap: 12 },
  h1: { fontSize: 24, fontWeight: '800', color: colors.text },
  h2: { fontSize: 17, fontWeight: '700', color: colors.text },
  big: { fontSize: 30, fontWeight: '800', color: '#fff' },
  summary: { backgroundColor: colors.primary, borderRadius: 16, padding: 18, gap: 2 },
  summaryText: { color: 'rgba(255,255,255,0.9)' },
  section: { fontSize: 16, fontWeight: '700', color: colors.text, marginTop: 4 },
  card: { backgroundColor: colors.card, borderRadius: 14, padding: 14, gap: 8, borderWidth: 1, borderColor: colors.border },
  cardHead: { flexDirection: 'row', alignItems: 'center' },
  badge: { alignSelf: 'flex-start', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  badgeText: { fontWeight: '700', fontSize: 12 },
  remove: { color: colors.muted, fontSize: 18, paddingHorizontal: 4 },
  muted: { color: colors.muted },
  small: { color: colors.muted, fontSize: 12 },
  link: { color: colors.primary, fontWeight: '600' },
  primary: { backgroundColor: colors.primary, borderRadius: 12, paddingVertical: 13, alignItems: 'center' },
  primaryText: { color: '#fff', fontWeight: '700', fontSize: 16 },
  secondary: { borderWidth: 1, borderColor: colors.border, borderRadius: 12, paddingVertical: 13, alignItems: 'center' },
  secondaryText: { color: colors.text, fontWeight: '600', fontSize: 16 },
})
