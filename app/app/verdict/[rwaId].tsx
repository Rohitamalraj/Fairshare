import { useQuery } from '@tanstack/react-query'
import { router, Stack, useLocalSearchParams } from 'expo-router'
import React, { useState } from 'react'
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native'
import { Attribution } from '@/components/attribution'
import { BuyPanel } from '@/components/buy-panel'
import { AddToSip } from '@/components/add-to-sip'
import { api, TokenRow, Verdict } from '@/lib/api'
import { colors, levelStyle } from '@/constants/theme'

const AMOUNTS = [5, 20, 50, 500]

const MARKET_LABEL: Record<Verdict['marketStatus'], string> = {
  OPEN: 'US market open',
  PRE_POST: 'US market closed (extended hours)',
  CLOSED_OVERNIGHT: 'US market closed (overnight)',
  WEEKEND: 'US market closed (weekend)',
  HOLIDAY: 'US market closed (holiday)',
}

const STATUS_LABEL: Record<TokenRow['status'], { text: string; fg: string; bg: string }> = {
  BEST: { text: 'Best option', fg: colors.fair, bg: colors.fairBg },
  OK: { text: 'OK', fg: colors.fair, bg: colors.fairBg },
  COSTLY: { text: 'Costly', fg: colors.caution, bg: colors.cautionBg },
  TRAP: { text: 'Avoid', fg: colors.avoid, bg: colors.avoidBg },
  NO_ROUTE: { text: 'No market', fg: colors.muted, bg: colors.border },
  QUOTE_UNAVAILABLE: { text: 'Quote unavailable', fg: colors.muted, bg: colors.border },
}

const money = (x: number | null) => (x == null ? '—' : `$${x >= 100 ? x.toFixed(2) : x.toPrecision(4)}`)
const pct = (x: number | null, signed = false) => (x == null ? '—' : `${signed && x >= 0 ? '+' : ''}${x.toFixed(2)}%`)
const usdShort = (x: number | null) =>
  x == null ? '—' : x >= 1e6 ? `$${(x / 1e6).toFixed(1)}M` : x >= 1e3 ? `$${(x / 1e3).toFixed(0)}k` : `$${x.toFixed(0)}`

function untilText(iso: string | null) {
  if (!iso) return ''
  const mins = Math.max(0, Math.round((new Date(iso).getTime() - Date.now()) / 60000))
  const h = Math.floor(mins / 60)
  return h >= 24 ? ` · reopens in ${Math.floor(h / 24)}d ${h % 24}h` : ` · reopens in ${h}h ${mins % 60}m`
}

function TokenCard({ t }: { t: TokenRow }) {
  const st = STATUS_LABEL[t.status]
  return (
    <View style={[s.card, t.status === 'BEST' && { borderColor: colors.fair, borderWidth: 2 }]}>
      <View style={s.cardHead}>
        <View style={{ flex: 1 }}>
          <Text style={s.symbol}>{t.symbol}</Text>
          <Text style={s.muted}>by {t.issuer}</Text>
        </View>
        <View style={[s.badge, { backgroundColor: st.bg }]}>
          <Text style={[s.badgeText, { color: st.fg }]}>{st.text}</Text>
        </View>
      </View>
      <View style={s.grid}>
        <Stat label="Price" value={money(t.price)} />
        <Stat label="Price impact" value={pct(t.impactPct)} warn={t.status === 'TRAP' || t.status === 'COSTLY'} />
        <Stat label="DEX liquidity" value={usdShort(t.liquidityUsd)} />
        <Stat label="vs last market close" value={pct(t.driftPct, true)} />
      </View>
      <Text style={s.small}>Dividends: {t.dividendStyle}</Text>
      {t.route.length > 0 ? <Text style={s.small}>Route: {t.route.join(' → ')}</Text> : null}
    </View>
  )
}

function Stat({ label, value, warn }: { label: string; value: string; warn?: boolean }) {
  return (
    <View style={s.stat}>
      <Text style={s.statLabel}>{label}</Text>
      <Text style={[s.statValue, warn && { color: colors.avoid }]}>{value}</Text>
    </View>
  )
}

export default function VerdictScreen() {
  const { rwaId, amount: amountParam } = useLocalSearchParams<{ rwaId: string; amount?: string }>()
  const initial = Number(amountParam) > 0 ? Number(amountParam) : 5
  const [amount, setAmount] = useState(initial)
  const amounts = AMOUNTS.includes(initial) ? AMOUNTS : [...AMOUNTS, initial].sort((a, b) => a - b)
  const q = useQuery({ queryKey: ['verdict', rwaId, amount], queryFn: () => api.verdict(rwaId, amount), staleTime: 30_000 })
  const v = q.data
  const lv = v ? levelStyle[v.verdict.level] : null

  return (
    <>
      <Stack.Screen options={{ title: v?.brand ?? 'Verdict' }} />
      <ScrollView
        style={{ backgroundColor: colors.bg }}
        contentContainerStyle={s.content}
        refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => void q.refetch()} />}
      >
        <View style={s.amounts}>
          <Text style={s.muted}>Buy amount</Text>
          {amounts.map((a) => (
            <Pressable key={a} onPress={() => setAmount(a)} style={[s.amt, a === amount && s.amtOn]}>
              <Text style={[s.amtText, a === amount && { color: '#fff' }]}>${a}</Text>
            </Pressable>
          ))}
        </View>

        {q.isLoading ? (
          <View style={{ padding: 32, alignItems: 'center', gap: 8 }}>
            <ActivityIndicator />
            <Text style={s.muted}>Checking every tokenized version…</Text>
          </View>
        ) : q.isError ? (
          <View style={[s.banner, { backgroundColor: colors.avoidBg }]}>
            <Text style={{ color: colors.avoid }}>{(q.error as Error).message}</Text>
            <Text style={s.small}>Pull down to try again.</Text>
          </View>
        ) : v && lv ? (
          <>
            <View style={[s.banner, { backgroundColor: lv.bg }]}>
              <Text style={[s.level, { color: lv.fg }]}>
                {lv.icon} {lv.label}
              </Text>
              <Text style={[s.bannerText, { color: lv.fg }]}>{v.verdict.text}</Text>
            </View>

            {v.verdict.warnings.map((w) => (
              <View key={w} style={[s.banner, { backgroundColor: colors.avoidBg, paddingVertical: 10 }]}>
                <Text style={{ color: colors.avoid }}>⚠ {w}</Text>
              </View>
            ))}

            <BuyPanel key={`${v.rwaId}:${v.amountUsd}`} v={v} />
            <AddToSip rwaId={v.rwaId} brand={v.brand} />

            <Text style={s.small}>
              {MARKET_LABEL[v.marketStatus]}
              {untilText(v.reopensAt)}
              {v.stale ? ' · showing cached data' : ''}
            </Text>

            <Text style={s.section}>
              {v.tokens.length} tokenized version{v.tokens.length === 1 ? '' : 's'} of {v.ticker} on Solana
            </Text>
            {[...v.tokens]
              .sort((a, b) => order(a) - order(b))
              .map((t) => (
                <TokenCard key={t.mint} t={t} />
              ))}

            <Text style={s.link} onPress={() => router.push({ pathname: '/proof', params: { rwaId: v.rwaId } })}>
              Compare what each token costs at $5, $50 and $500 ›
            </Text>

            <View style={s.note}>
              <Text style={s.small}>
                Price impact is from a live Jupiter quote for ${amount}. “vs last market close” compares to the last price recorded during US
                market hours; when markets are closed, gaps can reflect real news. Tokenized stocks are not available to US persons. Not
                investment advice.
              </Text>
            </View>
          </>
        ) : null}

        <Attribution />
      </ScrollView>
    </>
  )
}

const ORDER: TokenRow['status'][] = ['BEST', 'OK', 'COSTLY', 'QUOTE_UNAVAILABLE', 'NO_ROUTE', 'TRAP']
const order = (t: TokenRow) => ORDER.indexOf(t.status)

const s = StyleSheet.create({
  content: { padding: 16, gap: 12 },
  amounts: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  amt: { borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 6 },
  amtOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  amtText: { color: colors.text, fontWeight: '600' },
  banner: { borderRadius: 14, padding: 16, gap: 4 },
  level: { fontSize: 22, fontWeight: '800' },
  bannerText: { fontSize: 16 },
  section: { fontSize: 16, fontWeight: '700', color: colors.text, marginTop: 4 },
  card: { backgroundColor: colors.card, borderRadius: 14, padding: 14, gap: 10, borderWidth: 1, borderColor: colors.border },
  cardHead: { flexDirection: 'row', alignItems: 'center' },
  symbol: { fontSize: 18, fontWeight: '700', color: colors.text },
  badge: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  badgeText: { fontWeight: '700', fontSize: 12 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 8 },
  stat: { width: '50%' },
  statLabel: { color: colors.muted, fontSize: 12 },
  statValue: { color: colors.text, fontSize: 16, fontWeight: '600' },
  small: { color: colors.muted, fontSize: 12 },
  muted: { color: colors.muted },
  note: { paddingTop: 4 },
  link: { color: colors.primary, fontWeight: '600' },
})
