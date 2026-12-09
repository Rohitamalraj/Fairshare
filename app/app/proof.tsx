// "Why the right token matters": live proof from Jupiter quotes. Market-wide at $50, or one brand at $5/$50/$500.
import { useQuery } from '@tanstack/react-query'
import { router, Stack, useLocalSearchParams } from 'expo-router'
import React from 'react'
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native'
import { Attribution } from '@/components/attribution'
import { colors } from '@/constants/theme'
import { api, BrandProof, MarketProof, ProofRow } from '@/lib/api'

const usd = (x: number) => (x >= 100 ? `$${x.toFixed(0)}` : x >= 1 ? `$${x.toFixed(2)}` : `$${x.toFixed(3)}`)
const FOOTNOTE =
  'Cost = price impact × amount, from live Jupiter quotes: value lost on the swap versus the pool price. Price gaps between tokens and network fees are not included. Not investment advice.'

export default function ProofScreen() {
  const { rwaId } = useLocalSearchParams<{ rwaId?: string }>()
  return rwaId ? <BrandView rwaId={rwaId} /> : <MarketView />
}

function MarketView() {
  // The server builds this in the background (about a minute on first run); poll until it is ready.
  const q = useQuery({
    queryKey: ['proof'],
    queryFn: api.marketProof,
    refetchInterval: (query) => (query.state.data && 'computing' in query.state.data ? 5000 : false),
  })
  const m = q.data && !('computing' in q.data) ? (q.data as MarketProof) : null

  return (
    <ScrollView
      style={{ backgroundColor: colors.bg }}
      contentContainerStyle={s.content}
      refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => void q.refetch()} />}
    >
      <Stack.Screen options={{ title: 'Why the token matters' }} />
      {q.isError ? (
        <Text style={{ color: colors.avoid }}>{(q.error as Error).message} Pull down to try again.</Text>
      ) : !m ? (
        <View style={{ padding: 32, alignItems: 'center', gap: 8 }}>
          <ActivityIndicator />
          <Text style={[s.muted, { textAlign: 'center' }]}>Getting live quotes for every tokenized stock… this takes about a minute the first time.</Text>
        </View>
      ) : (
        <>
          <Text style={s.h1}>The same stock, very different costs</Text>
          <Text style={s.muted}>
            {m.totals.tokens} tokens for {m.totals.brands} companies on Solana, priced live for a ${m.amountUsd} buy.
          </Text>

          <View style={[s.stat, { backgroundColor: colors.avoidBg }]}>
            <Text style={[s.big, { color: colors.avoid }]}>{m.totals.traps} traps</Text>
            <Text style={{ color: colors.avoid }}>
              tokens where ${m.amountUsd} would lose about {usd(m.totals.avgTrapLossUsd)} to price impact. Fairshare flags every one.
            </Text>
          </View>
          <View style={[s.stat, { backgroundColor: colors.border }]}>
            <Text style={[s.big, { color: colors.text }]}>{m.totals.noMarket} can’t be bought</Text>
            <Text style={s.muted}>tokens with no trading market on Solana right now. Fairshare skips them.</Text>
          </View>
          <View style={[s.stat, { backgroundColor: colors.fairBg }]}>
            <Text style={[s.big, { color: colors.fair }]}>{m.totals.buyableBrands} of {m.totals.brands} brands</Text>
            <Text style={{ color: colors.fair }}>
              have a token you can buy fairly today. Where there are two good options, Fairshare’s pick saves {usd(m.totals.avgSavedVsRunnerUpUsd)} on average
              vs the other.
            </Text>
          </View>

          <Text style={s.section}>By company (tap for detail)</Text>
          {m.brands.map((b) => (
            <Pressable key={b.rwaId} style={s.row} onPress={() => router.push({ pathname: '/proof', params: { rwaId: b.rwaId } })}>
              <View style={{ flex: 1 }}>
                <Text style={s.rowTitle}>{b.brand}</Text>
                <Text style={s.muted}>
                  {b.best ? `Pick: ${b.best}` : 'No fair option today'} · {b.tokens} token{b.tokens === 1 ? '' : 's'}
                </Text>
              </View>
              {b.traps > 0 ? (
                <View style={[s.badge, { backgroundColor: colors.avoidBg }]}>
                  <Text style={[s.badgeText, { color: colors.avoid }]}>
                    {b.traps} trap{b.traps === 1 ? '' : 's'}: −{usd(b.trapLossUsd ?? 0)}
                  </Text>
                </View>
              ) : b.noMarket === b.tokens ? (
                <Text style={s.muted}>no market</Text>
              ) : null}
              <Text style={s.chev}>›</Text>
            </Pressable>
          ))}
          <Text style={s.small}>
            Checked {new Date(m.asOf).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}. {FOOTNOTE}
          </Text>
          <Attribution />
        </>
      )}
    </ScrollView>
  )
}

function BrandView({ rwaId }: { rwaId: string }) {
  const q = useQuery({ queryKey: ['proof', rwaId], queryFn: () => api.brandProof(rwaId) })
  const p: BrandProof | undefined = q.data

  return (
    <ScrollView
      style={{ backgroundColor: colors.bg }}
      contentContainerStyle={s.content}
      refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => void q.refetch()} />}
    >
      <Stack.Screen options={{ title: p ? `${p.brand}: token costs` : 'Token costs' }} />
      {q.isLoading ? (
        <View style={{ padding: 32, alignItems: 'center', gap: 8 }}>
          <ActivityIndicator />
          <Text style={s.muted}>Quoting every version at $5, $50 and $500…</Text>
        </View>
      ) : q.isError ? (
        <Text style={{ color: colors.avoid }}>{(q.error as Error).message} Pull down to try again.</Text>
      ) : p ? (
        <>
          <Text style={s.h1}>What each {p.ticker} token costs you</Text>
          {p.amounts.map((a) => (
            <View key={a.amountUsd} style={s.card}>
              <Text style={s.h2}>Buying ${a.amountUsd}</Text>
              {[...a.tokens]
                .sort((x, y) => (x.costUsd ?? Infinity) - (y.costUsd ?? Infinity))
                .map((t, i) => (
                  <CostRow key={`${t.symbol}-${t.issuer}-${i}`} t={t} amount={a.amountUsd} />
                ))}
              {a.best && a.traps.length ? (
                <Text style={[s.small, { color: colors.avoid }]}>
                  Picking {a.traps[0].symbol} ({a.traps[0].issuer}) instead of {a.best.symbol} would lose {usd(a.traps[0].costUsd ?? 0)} of your $
                  {a.amountUsd}.
                </Text>
              ) : null}
              {a.best && a.runnerUp && (a.savedVsRunnerUpUsd ?? 0) > 0 ? (
                <Text style={[s.small, { color: colors.fair }]}>
                  {a.best.symbol} saves {usd(a.savedVsRunnerUpUsd!)} vs {a.runnerUp.symbol}.
                </Text>
              ) : null}
            </View>
          ))}
          <Pressable style={s.primary} onPress={() => router.push({ pathname: '/verdict/[rwaId]', params: { rwaId: p.rwaId } })}>
            <Text style={s.primaryText}>See {p.brand} verdict</Text>
          </Pressable>
          <Text style={s.small}>{FOOTNOTE}</Text>
          <Attribution />
        </>
      ) : null}
    </ScrollView>
  )
}

function CostRow({ t, amount }: { t: ProofRow; amount: number }) {
  const color = t.status === 'BEST' ? colors.fair : t.status === 'TRAP' ? colors.avoid : t.status === 'COSTLY' ? colors.caution : colors.text
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <Text style={[s.sym, { color }]}>
        {t.status === 'BEST' ? '✓ ' : ''}
        {t.symbol}
      </Text>
      <Text style={[s.muted, { flex: 1 }]} numberOfLines={1}>
        {t.issuer}
      </Text>
      <Text style={[s.cost, { color }]}>
        {t.costUsd == null ? 'no market' : t.costUsd >= amount * 0.999 ? `−${usd(amount)} (all)` : `−${usd(t.costUsd)}`}
      </Text>
    </View>
  )
}

const s = StyleSheet.create({
  content: { padding: 16, gap: 12 },
  h1: { fontSize: 22, fontWeight: '800', color: colors.text },
  h2: { fontSize: 16, fontWeight: '700', color: colors.text },
  big: { fontSize: 24, fontWeight: '800' },
  stat: { borderRadius: 14, padding: 14, gap: 2 },
  section: { fontSize: 16, fontWeight: '700', color: colors.text, marginTop: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.card, borderRadius: 12, padding: 12, borderWidth: 1, borderColor: colors.border },
  rowTitle: { fontSize: 16, fontWeight: '600', color: colors.text },
  badge: { borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3 },
  badgeText: { fontWeight: '700', fontSize: 12 },
  chev: { fontSize: 22, color: colors.muted },
  card: { backgroundColor: colors.card, borderRadius: 14, padding: 14, gap: 8, borderWidth: 1, borderColor: colors.border },
  sym: { fontWeight: '700', width: 90 },
  cost: { fontWeight: '700' },
  muted: { color: colors.muted },
  small: { color: colors.muted, fontSize: 12 },
  primary: { backgroundColor: colors.primary, borderRadius: 12, paddingVertical: 13, alignItems: 'center' },
  primaryText: { color: '#fff', fontWeight: '700', fontSize: 16 },
})
