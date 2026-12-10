// Markets: live tokenized stocks with real logos, a "Snap it. Own it." hero, top movers and the full list.
import { router } from 'expo-router'
import React, { useMemo, useRef, useState } from 'react'
import { Keyboard, RefreshControl, ScrollView, StyleSheet, TextInput, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Attribution } from '@/components/attribution'
import { MoverCard, StockRow, useMarket } from '@/components/market'
import { ErrorNote, FadeIn, Ionicons, Pills, Pressy, Skeleton, Txt } from '@/components/ui'
import { colors, fonts, radius, TAB_SPACE } from '@/constants/theme'
import { api } from '@/lib/api'
import { useQuery } from '@tanstack/react-query'

type Sort = 'popular' | 'gainers' | 'losers'

export default function MarketsScreen() {
  const m = useMarket()
  const [q, setQ] = useState('')
  const [sort, setSort] = useState<Sort>('popular')
  const input = useRef<React.ComponentRef<typeof TextInput>>(null)
  const open = m.data?.marketStatus === 'OPEN' // server's NYSE calendar (holidays included)
  const term = q.trim()
  // Server search understands products and sub-brands ("iPhone", "Sprite"); filter the list by its hits.
  const search = useQuery({ queryKey: ['search', term], queryFn: () => api.searchBrands(term), enabled: term.length > 0 })

  const all = m.data?.brands ?? []
  const list = useMemo(() => {
    if (term) {
      const hits = new Set((search.data ?? []).map((h) => h.rwaId))
      return all.filter((b) => hits.has(b.rwaId))
    }
    const xs = [...all]
    if (sort === 'gainers') xs.sort((a, b) => (b.change24hPct ?? -99) - (a.change24hPct ?? -99))
    if (sort === 'losers') xs.sort((a, b) => (a.change24hPct ?? 99) - (b.change24hPct ?? 99))
    return xs
  }, [all, sort, term, search.data])
  const movers = useMemo(() => [...all].sort((a, b) => Math.abs(b.change24hPct ?? 0) - Math.abs(a.change24hPct ?? 0)).slice(0, 6), [all])

  const openStock = (rwaId: string) => {
    Keyboard.dismiss()
    router.push({ pathname: '/verdict/[rwaId]', params: { rwaId } })
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top']}>
      <ScrollView
        contentContainerStyle={s.content}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl tintColor={colors.lime} refreshing={m.isRefetching} onRefresh={() => void m.refetch()} />}
      >
        {/* Header */}
        <FadeIn style={s.header}>
          <Txt v="h1" style={{ letterSpacing: -1.2 }}>
            fairshare<Txt v="h1" style={{ color: colors.primaryDeep }}>.</Txt>
          </Txt>
          <View style={[s.status, { backgroundColor: open ? colors.fairBg : colors.card }]}>
            <View style={[s.dot, { backgroundColor: open ? colors.up : colors.faint }]} />
            <Txt v="caption" style={{ color: open ? colors.up : colors.muted }}>
              {open ? 'US market open' : 'US market closed'}
            </Txt>
          </View>
        </FadeIn>

        {/* Hero */}
        <FadeIn delay={60}>
          <Pressy onPress={() => router.push('/snap')} style={s.hero} scaleTo={0.985} accessibilityLabel="Snap a product to find its stock">
            <View style={{ flex: 1, gap: 6 }}>
              <Txt v="label" style={{ color: colors.lime }}>
                SNAP TO OWN
              </Txt>
              <Txt v="display" style={{ color: '#fff', fontSize: 32, lineHeight: 36 }}>
                Snap it.{'\n'}
                <Txt v="display" style={{ color: colors.lime, fontSize: 32, lineHeight: 36 }}>
                  Own it.
                </Txt>
              </Txt>
              <Txt style={{ color: colors.muted }}>Point at anything you buy. We find the stock and the fairest way to own it.</Txt>
            </View>
            <View style={s.heroBtn}>
              <Ionicons name="scan" size={30} color={colors.ink} />
            </View>
          </Pressy>
        </FadeIn>

        {/* Search */}
        <View style={s.search}>
          <Ionicons name="search" size={18} color={colors.muted} />
          <TextInput
            ref={input}
            value={q}
            onChangeText={setQ}
            placeholder="Search stocks or products (iPhone, Sprite…)"
            placeholderTextColor={colors.faint}
            style={s.input}
            autoCorrect={false}
            returnKeyType="search"
          />
          {q ? (
            <Pressy onPress={() => setQ('')} hitSlop={10} accessibilityLabel="Clear search">
              <Ionicons name="close-circle" size={18} color={colors.faint} />
            </Pressy>
          ) : null}
        </View>

        {m.isLoading ? (
          <View style={{ gap: 10 }}>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Skeleton height={170} style={{ width: 152 }} />
              <Skeleton height={170} style={{ width: 152 }} />
            </View>
            <Skeleton height={70} />
            <Skeleton height={70} />
            <Skeleton height={70} />
          </View>
        ) : m.isError ? (
          <ErrorNote message={(m.error as Error).message} />
        ) : (
          <>
            {!term ? (
              <>
                <View style={s.sectionHead}>
                  <Txt v="h2">Top movers</Txt>
                  <Txt v="caption">24h</Txt>
                </View>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingRight: 16 }} style={{ marginHorizontal: -16, paddingLeft: 16 }}>
                  {movers.map((b) => (
                    <MoverCard key={b.rwaId} b={b} onPress={() => openStock(b.rwaId)} />
                  ))}
                </ScrollView>
              </>
            ) : null}

            <View style={s.sectionHead}>
              <Txt v="h2">{term ? 'Results' : 'Stocks on Solana'}</Txt>
              {!term ? (
                <Pills
                  value={sort}
                  onChange={setSort}
                  options={[
                    { value: 'popular', label: 'All' },
                    { value: 'gainers', label: 'Gainers' },
                    { value: 'losers', label: 'Losers' },
                  ]}
                />
              ) : null}
            </View>
            {term && !search.isLoading && list.length === 0 ? (
              <Txt v="muted" style={{ textAlign: 'center', paddingVertical: 16 }}>
                No tokenized stock found for “{term}”.
              </Txt>
            ) : null}
            {list.map((b, i) => (
              <StockRow key={b.rwaId} b={b} index={i} onPress={() => openStock(b.rwaId)} />
            ))}
            <Txt v="caption" style={{ textAlign: 'center' }}>
              Prices of the most-traded token for each stock. Tap one to compare every version.
            </Txt>
            <Attribution />
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  )
}

const s = StyleSheet.create({
  content: { padding: 16, gap: 14, paddingBottom: TAB_SPACE },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  status: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 6, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.border },
  dot: { width: 7, height: 7, borderRadius: 4 },
  hero: { flexDirection: 'row', alignItems: 'flex-end', gap: 12, backgroundColor: colors.raised, borderRadius: radius.xl, padding: 20, borderWidth: 1, borderColor: '#2A2F17' },
  heroBtn: { width: 64, height: 64, borderRadius: 32, backgroundColor: colors.lime, alignItems: 'center', justifyContent: 'center' },
  search: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.card, borderRadius: radius.pill, paddingHorizontal: 16, borderWidth: 1, borderColor: colors.border },
  input: { flex: 1, paddingVertical: 12, fontSize: 15, fontFamily: fonts.regular, color: colors.text },
  sectionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 6 },
})
