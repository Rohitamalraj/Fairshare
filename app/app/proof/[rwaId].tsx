// One company: what each tokenized version costs at $5, $50 and $500, from live Jupiter quotes.
import { useQuery } from '@tanstack/react-query'
import { router, useLocalSearchParams } from 'expo-router'
import React from 'react'
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native'
import { Attribution } from '@/components/attribution'
import { Logo, useMarket } from '@/components/market'
import { Button, Card, ErrorNote, FadeIn, Ionicons, Loading, Txt } from '@/components/ui'
import { colors } from '@/constants/theme'
import { api, ProofRow } from '@/lib/api'
import { PROOF_FOOTNOTE as FOOTNOTE, usd } from '@/lib/format'

export default function BrandProofScreen() {
  const { rwaId } = useLocalSearchParams<{ rwaId: string }>()
  const q = useQuery({ queryKey: ['proof', rwaId], queryFn: () => api.brandProof(rwaId) })
  const p = q.data
  const market = useMarket()

  return (
    <ScrollView
      style={{ backgroundColor: colors.bg }}
      contentContainerStyle={s.content}
      refreshControl={<RefreshControl tintColor={colors.primaryDeep} refreshing={q.isRefetching} onRefresh={() => void q.refetch()} />}
    >
      <FadeIn style={s.title}>
        <Logo uri={market.data?.brands.find((x) => x.rwaId === rwaId)?.logo} name={p?.brand ?? rwaId} size={48} />
        <View style={{ flex: 1 }}>
          <Txt v="h1">{p ? `${p.ticker} token costs` : 'Token costs'}</Txt>
          <Txt v="muted">{p ? `${p.brand}, every version on Solana` : 'Quoting every version…'}</Txt>
        </View>
      </FadeIn>

      {q.isLoading ? (
        <Loading text="Quoting every version at $5, $50 and $500…" />
      ) : q.isError ? (
        <ErrorNote message={(q.error as Error).message} />
      ) : p ? (
        <>
          {p.amounts.map((a, i) => (
            <Card key={a.amountUsd} index={i}>
              <Txt v="label">BUYING ${a.amountUsd}</Txt>
              {[...a.tokens]
                .sort((x, y) => (x.costUsd ?? Infinity) - (y.costUsd ?? Infinity))
                .map((t, j) => (
                  <CostRow key={`${t.symbol}-${t.issuer}-${j}`} t={t} amount={a.amountUsd} />
                ))}
              {a.best && a.traps.length ? (
                <View style={[s.note, { backgroundColor: colors.avoidBg }]}>
                  <Ionicons name="warning" size={16} color={colors.avoid} />
                  <Txt v="caption" style={{ color: colors.avoid, flex: 1 }}>
                    Picking {a.traps[0].symbol} ({a.traps[0].issuer}) instead of {a.best.symbol} would lose {usd(a.traps[0].costUsd ?? 0)} of your $
                    {a.amountUsd}.
                  </Txt>
                </View>
              ) : null}
              {a.best && a.runnerUp && (a.savedVsRunnerUpUsd ?? 0) > 0 ? (
                <View style={[s.note, { backgroundColor: colors.fairBg }]}>
                  <Ionicons name="checkmark-circle" size={16} color={colors.fair} />
                  <Txt v="caption" style={{ color: colors.fair, flex: 1 }}>
                    {a.best.symbol} saves {usd(a.savedVsRunnerUpUsd!)} vs {a.runnerUp.symbol}.
                  </Txt>
                </View>
              ) : null}
            </Card>
          ))}
          <Button title={`See ${p.brand} verdict`} icon="arrow-forward" onPress={() => router.push({ pathname: '/verdict/[rwaId]', params: { rwaId: p.rwaId } })} />
          <Txt v="caption">{FOOTNOTE}</Txt>
          <Attribution />
        </>
      ) : null}
    </ScrollView>
  )
}

function CostRow({ t, amount }: { t: ProofRow; amount: number }) {
  const color = t.status === 'BEST' ? colors.fair : t.status === 'TRAP' ? colors.avoid : t.status === 'COSTLY' ? colors.caution : colors.text
  return (
    <View style={s.row}>
      <View style={{ width: 92, flexDirection: 'row', alignItems: 'center', gap: 4 }}>
        {t.status === 'BEST' ? <Ionicons name="checkmark-circle" size={15} color={colors.fair} /> : null}
        <Txt v="title" style={{ color }} numberOfLines={1}>
          {t.symbol}
        </Txt>
      </View>
      <Txt v="muted" style={{ flex: 1 }} numberOfLines={1}>
        {t.issuer}
      </Txt>
      <Txt v="title" style={{ color: t.costUsd == null ? colors.faint : color }}>
        {t.costUsd == null ? 'no market' : t.costUsd >= amount * 0.999 ? `−${usd(amount)} (all)` : `−${usd(t.costUsd)}`}
      </Txt>
    </View>
  )
}

const s = StyleSheet.create({
  content: { padding: 16, gap: 12, paddingBottom: 32 },
  title: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 2 },
  note: { flexDirection: 'row', gap: 8, alignItems: 'flex-start', borderRadius: 12, padding: 10 },
})
