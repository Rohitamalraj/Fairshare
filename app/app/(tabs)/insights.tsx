// Insights: live proof that the token you pick matters. Every company at $50, from Jupiter quotes.
import { useQuery } from '@tanstack/react-query'
import { router } from 'expo-router'
import React, { useEffect, useState } from 'react'
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Attribution } from '@/components/attribution'
import { Badge, Card, ErrorNote, FadeIn, IconName, Ionicons, Loading, Row, Section, Txt } from '@/components/ui'
import { colors, TAB_SPACE } from '@/constants/theme'
import { Logo, useMarket } from '@/components/market'
import { api, MarketProof } from '@/lib/api'
import { PROOF_FOOTNOTE as FOOTNOTE, usd } from '@/lib/format'

/** Counts up from 0 on first show. */
function CountUp({ to, format = (n: number) => String(Math.round(n)) }: { to: number; format?: (n: number) => string }) {
  const [n, setN] = useState(0)
  useEffect(() => {
    const start = Date.now()
    let raf = 0
    const tick = () => {
      const t = Math.min(1, (Date.now() - start) / 900)
      setN(to * (1 - Math.pow(1 - t, 3)))
      if (t < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [to])
  return <>{format(n)}</>
}

function Stat({ index, icon, value, label, fg, bg }: { index: number; icon: IconName; value: React.ReactNode; label: string; fg: string; bg: string }) {
  return (
    <Card index={index} tone={bg} style={{ gap: 4 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Ionicons name={icon} size={20} color={fg} />
        <Txt v="h1" style={{ color: fg }}>
          {value}
        </Txt>
      </View>
      <Txt style={{ color: fg }}>{label}</Txt>
    </Card>
  )
}

export default function InsightsScreen() {
  // The server builds this in the background (about a minute on first run); poll until it is ready.
  const q = useQuery({
    queryKey: ['proof'],
    queryFn: api.marketProof,
    refetchInterval: (query) => (query.state.data && 'computing' in query.state.data ? 5000 : false),
  })
  const m = q.data && !('computing' in q.data) ? (q.data as MarketProof) : null
  const market = useMarket()

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top']}>
      <ScrollView
        contentContainerStyle={s.content}
        refreshControl={<RefreshControl tintColor={colors.primaryDeep} refreshing={q.isRefetching} onRefresh={() => void q.refetch()} />}
      >
        <FadeIn>
          <Txt v="h1">Insights</Txt>
          <Txt v="muted">The same stock can cost very different amounts depending on the token you pick.</Txt>
        </FadeIn>

        {q.isError ? (
          <ErrorNote message={(q.error as Error).message} />
        ) : !m ? (
          <Loading text="Getting live quotes for every tokenized stock… about a minute the first time." blocks={4} />
        ) : (
          <>
            <Txt v="caption">
              {m.totals.tokens} tokens · {m.totals.brands} companies · priced for a ${m.amountUsd} buy
            </Txt>
            <Stat
              index={0}
              icon="warning"
              fg={colors.avoid}
              bg={colors.avoidBg}
              value={<CountUp to={m.totals.traps} format={(n) => `${Math.round(n)} traps`} />}
              label={`Tokens where $${m.amountUsd} would lose about ${usd(m.totals.avgTrapLossUsd)} to price impact. Fairshare flags every one.`}
            />
            <Stat
              index={1}
              icon="remove-circle-outline"
              fg={colors.text}
              bg={colors.card}
              value={<CountUp to={m.totals.noMarket} format={(n) => `${Math.round(n)} can’t be bought`} />}
              label="Tokens with no trading market on Solana right now. Fairshare skips them."
            />
            <Stat
              index={2}
              icon="checkmark-circle"
              fg={colors.fair}
              bg={colors.fairBg}
              value={<CountUp to={m.totals.buyableBrands} format={(n) => `${Math.round(n)} of ${m.totals.brands} brands`} />}
              label={`Have a token you can buy fairly today. Where two are good, Fairshare’s pick saves ${usd(m.totals.avgSavedVsRunnerUpUsd)} on average.`}
            />

            <Section title="By company" />
            {m.brands.map((b, i) => (
              <Row
                key={b.rwaId}
                index={i + 3}
                leading={<Logo uri={market.data?.brands.find((x) => x.rwaId === b.rwaId)?.logo} name={b.brand} />}
                title={b.brand}
                subtitle={`${b.best ? `Pick ${b.best}` : 'No fair option today'} · ${b.tokens} token${b.tokens === 1 ? '' : 's'}`}
                right={
                  b.traps > 0 ? (
                    <Badge text={`−${usd(b.trapLossUsd ?? 0)}`} fg={colors.avoid} bg={colors.avoidBg} icon="warning" />
                  ) : b.noMarket === b.tokens ? (
                    <Badge text="No market" fg={colors.muted} bg={colors.tile} />
                  ) : undefined
                }
                onPress={() => router.push({ pathname: '/proof/[rwaId]', params: { rwaId: b.rwaId } })}
              />
            ))}
            <Txt v="caption">
              Checked {new Date(m.asOf).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}. {FOOTNOTE}
            </Txt>
            <Attribution />
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  )
}

const s = StyleSheet.create({
  content: { padding: 16, gap: 12, paddingBottom: TAB_SPACE },
})
