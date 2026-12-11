import { useQuery } from '@tanstack/react-query'
import { router, useLocalSearchParams } from 'expo-router'
import React, { useState } from 'react'
import { RefreshControl, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native'
import { Change, Logo, price, Sparkline, useMarket } from '@/components/market'
import { AddToSip } from '@/components/add-to-sip'
import { Attribution } from '@/components/attribution'
import { BuyPanel } from '@/components/buy-panel'
import { Badge, Card, ErrorNote, FadeIn, IconName, Ionicons, Loading, Pills, Row, Section, Txt } from '@/components/ui'
import { colors, levelStyle, radius } from '@/constants/theme'
import { api, TokenRow, Verdict } from '@/lib/api'

const AMOUNTS = [1, 5, 20, 50, 500]

const MARKET_LABEL: Record<Verdict['marketStatus'], string> = {
  OPEN: 'US market open',
  PRE_POST: 'US market closed (extended hours)',
  CLOSED_OVERNIGHT: 'US market closed (overnight)',
  WEEKEND: 'US market closed (weekend)',
  HOLIDAY: 'US market closed (holiday)',
}

const STATUS_LABEL: Record<TokenRow['status'], { text: string; fg: string; bg: string; icon: IconName }> = {
  BEST: { text: 'Best option', fg: colors.fair, bg: colors.fairBg, icon: 'checkmark-circle' },
  OK: { text: 'OK', fg: colors.fair, bg: colors.fairBg, icon: 'checkmark' },
  COSTLY: { text: 'Costly', fg: colors.caution, bg: colors.cautionBg, icon: 'trending-up' },
  TRAP: { text: 'Avoid', fg: colors.avoid, bg: colors.avoidBg, icon: 'warning' },
  NO_ROUTE: { text: 'No market', fg: colors.muted, bg: colors.tile, icon: 'remove-circle-outline' },
  QUOTE_UNAVAILABLE: { text: 'Quote unavailable', fg: colors.muted, bg: colors.tile, icon: 'cloud-offline-outline' },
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

function TokenCard({ t, index, logo }: { t: TokenRow; index: number; logo?: string }) {
  const st = STATUS_LABEL[t.status]
  const best = t.status === 'BEST'
  return (
    <Card index={index} style={best ? { borderWidth: 2, borderColor: colors.fair } : undefined}>
      <View style={s.cardHead}>
        <Logo uri={logo} name={t.symbol} />
        <View style={{ flex: 1 }}>
          <Txt v="title">{t.symbol}</Txt>
          <Txt v="caption">
            by {t.issuer}
            {t.preIpo ? <Txt v="caption" style={{ color: colors.caution }}>{'  ·  Pre-IPO, higher risk'}</Txt> : null}
          </Txt>
        </View>
        <Badge text={st.text} fg={st.fg} bg={st.bg} icon={st.icon} />
      </View>
      <View style={s.grid}>
        <Stat label="Price" value={money(t.price)} />
        <Stat label="Price impact" value={pct(t.impactPct)} warn={t.status === 'TRAP' || t.status === 'COSTLY'} />
        <Stat label="DEX liquidity" value={usdShort(t.liquidityUsd)} />
        <Stat label="vs last close" value={pct(t.driftPct, true)} />
      </View>
      <Txt v="caption">
        Dividends: {t.dividendStyle}
        {t.route.length > 0 ? `  ·  Route: ${t.route.join(' → ')}` : ''}
      </Txt>
    </Card>
  )
}

function Stat({ label, value, warn }: { label: string; value: string; warn?: boolean }) {
  return (
    <View style={s.stat}>
      <Txt v="caption">{label}</Txt>
      <Txt v="title" style={warn ? { color: colors.avoid } : undefined}>
        {value}
      </Txt>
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
  const market = useMarket()
  const mb = market.data?.brands.find((b) => b.rwaId === rwaId)
  const chartW = useWindowDimensions().width - 64

  return (
    <ScrollView
      style={{ backgroundColor: colors.bg }}
      contentContainerStyle={s.content}
      refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => void q.refetch()} tintColor={colors.primaryDeep} />}
    >
      <FadeIn style={{ gap: 14 }}>
        <View style={s.title}>
          <Logo uri={mb?.logo} name={mb?.brand ?? v?.brand ?? rwaId} size={52} />
          <View style={{ flex: 1 }}>
            <Txt v="h1">{mb?.brand ?? v?.brand ?? ' '}</Txt>
            <Txt v="muted">{mb ? `${mb.ticker} · ${mb.tokens} tokenized version${mb.tokens === 1 ? '' : 's'}` : 'Checking every version…'}</Txt>
          </View>
        </View>
        {mb ? (
          <View style={s.chartCard}>
            <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' }}>
              <Txt v="display">{price(mb.price)}</Txt>
              <Change pct={mb.change24hPct} solid />
            </View>
            <Sparkline data={mb.spark} width={chartW} height={96} thickness={2.4} />
            <Txt v="caption">Last 7 days · most-traded token</Txt>
          </View>
        ) : null}
      </FadeIn>

      <View style={{ gap: 6 }}>
        <Txt v="label">BUY AMOUNT</Txt>
        <Pills value={amount} onChange={setAmount} options={amounts.map((a) => ({ value: a, label: `$${a}` }))} label={(a) => `${a} dollars`} />
      </View>

      {q.isLoading ? (
        <Loading text="Getting live quotes for every version…" />
      ) : q.isError ? (
        <ErrorNote message={(q.error as Error).message} />
      ) : v && lv ? (
        <>
          <Card index={0} tone={lv.bg} style={s.hero}>
            <View style={s.heroHead}>
              <Ionicons name={lv.icon} size={26} color={lv.fg} />
              <Txt v="h1" style={{ color: lv.fg }}>
                {lv.label}
              </Txt>
            </View>
            <Txt v="body" style={{ color: lv.fg }}>
              {v.verdict.text}
            </Txt>
          </Card>

          {v.verdict.warnings.map((w, i) => (
            <Card key={w} index={i + 1} tone={colors.avoidBg} style={s.warn}>
              <Ionicons name="warning" size={18} color={colors.avoid} />
              <Txt style={{ color: colors.avoid, flex: 1 }}>{w}</Txt>
            </Card>
          ))}

          <View style={s.market}>
            <Ionicons name={v.marketStatus === 'OPEN' ? 'radio-button-on' : 'moon-outline'} size={14} color={v.marketStatus === 'OPEN' ? colors.fair : colors.muted} />
            <Txt v="caption">
              {MARKET_LABEL[v.marketStatus]}
              {untilText(v.reopensAt)}
              {v.stale ? ' · showing cached data' : ''}
            </Txt>
          </View>

          <BuyPanel key={`${v.rwaId}:${v.amountUsd}`} v={v} />
          <AddToSip rwaId={v.rwaId} brand={v.brand} />

          <Section title={`${v.tokens.length} versions on Solana`} />
          {[...v.tokens]
            .sort((a, b) => order(a) - order(b))
            .map((t, i) => (
              <TokenCard key={t.mint} t={t} index={i + 2} logo={market.data?.tokenLogos[t.coinId]} />
            ))}

          <Row
            icon="bar-chart-outline"
            title="Compare costs"
            subtitle="What each token costs at $5, $50 and $500"
            onPress={() => router.push({ pathname: '/proof/[rwaId]', params: { rwaId: v.rwaId } })}
          />

          <Txt v="caption" style={{ paddingTop: 4 }}>
            Price impact is from a live Jupiter quote for ${amount}. “vs last close” compares to the last price recorded during US market hours; when
            markets are closed, gaps can reflect real news. Tokenized stocks are not available to US persons. Not investment advice.
          </Txt>
        </>
      ) : null}

      <Attribution />
    </ScrollView>
  )
}

const ORDER: TokenRow['status'][] = ['BEST', 'OK', 'COSTLY', 'QUOTE_UNAVAILABLE', 'NO_ROUTE', 'TRAP']
const order = (t: TokenRow) => ORDER.indexOf(t.status)

const s = StyleSheet.create({
  content: { padding: 16, gap: 12, paddingBottom: 32 },
  title: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  chartCard: { backgroundColor: colors.card, borderRadius: radius.lg, padding: 16, gap: 12, borderWidth: 1, borderColor: colors.border },
  hero: { gap: 6, paddingVertical: 18 },
  heroHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  warn: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  market: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 4 },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', backgroundColor: colors.bg, borderRadius: radius.md, padding: 12, rowGap: 12 },
  stat: { width: '50%', gap: 2 },
})
