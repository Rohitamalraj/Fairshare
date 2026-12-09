// Market building blocks: live logos/prices (one cached /market call), company logos, sparklines drawn with plain
// Views (no SVG dependency), price-change chips, stock rows and mover cards.
import { useQuery } from '@tanstack/react-query'
import { Image } from 'expo-image'
import React, { useMemo } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { Avatar, Card, Ionicons, Pressy, Txt } from '@/components/ui'
import { colors, fonts, radius } from '@/constants/theme'
import { api, MarketBrand } from '@/lib/api'

export function useMarket() {
  return useQuery({ queryKey: ['market'], queryFn: api.market, staleTime: 5 * 60_000, refetchInterval: 5 * 60_000 })
}
export function useBrandMarket(rwaId?: string) {
  const m = useMarket()
  return m.data?.brands.find((b) => b.rwaId === rwaId)
}

export const price = (x: number | null | undefined) =>
  x == null ? '—' : `$${x.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: x < 1 ? 4 : 2 })}`

// ── Logo with monogram fallback ─────────────────────────────────────────────
export function Logo({ uri, name, size = 40 }: { uri?: string | null; name: string; size?: number }) {
  if (!uri) return <Avatar name={name} size={size} />
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, overflow: 'hidden', backgroundColor: colors.tile }}>
      <Image source={{ uri }} style={{ width: size, height: size }} contentFit="cover" transition={200} cachePolicy="memory-disk" accessibilityLabel={`${name} logo`} />
    </View>
  )
}

// ── Change chip ─────────────────────────────────────────────────────────────
export function Change({ pct, solid }: { pct: number | null | undefined; solid?: boolean }) {
  if (pct == null) return <Txt v="caption">—</Txt>
  const up = pct >= 0
  const fg = up ? colors.up : colors.down
  return (
    <View style={[s.change, solid && { backgroundColor: up ? colors.fairBg : colors.avoidBg }]}>
      <Ionicons name={up ? 'caret-up' : 'caret-down'} size={10} color={fg} />
      <Text style={[s.changeText, { color: fg }]}>{Math.abs(pct).toFixed(2)}%</Text>
    </View>
  )
}

// ── Sparkline: line segments as rotated hairline Views ──────────────────────
export function Sparkline({ data, width, height, color, thickness = 2 }: { data: number[]; width: number; height: number; color?: string; thickness?: number }) {
  const segs = useMemo(() => {
    if (data.length < 2) return []
    const min = Math.min(...data)
    const max = Math.max(...data)
    const span = max - min || 1
    const pts = data.map((v, i) => ({ x: (i / (data.length - 1)) * width, y: height - ((v - min) / span) * (height - thickness) - thickness / 2 }))
    return pts.slice(1).map((p, i) => {
      const a = pts[i]
      const dx = p.x - a.x
      const dy = p.y - a.y
      const len = Math.sqrt(dx * dx + dy * dy)
      return { left: (a.x + p.x) / 2 - len / 2, top: (a.y + p.y) / 2 - thickness / 2, width: len + 0.6, angle: Math.atan2(dy, dx) }
    })
  }, [data, width, height, thickness])
  const c = color ?? (data.length > 1 && data[data.length - 1] >= data[0] ? colors.up : colors.down)
  return (
    <View style={{ width, height }} pointerEvents="none">
      {segs.map((g, i) => (
        <View
          key={i}
          style={{ position: 'absolute', left: g.left, top: g.top, width: g.width, height: thickness, borderRadius: thickness, backgroundColor: c, transform: [{ rotate: `${g.angle}rad` }] }}
        />
      ))}
    </View>
  )
}

const weekChange = (spark: number[]) => (spark.length > 1 ? (spark[spark.length - 1] / spark[0] - 1) * 100 : null)

// ── Stock row (list) ────────────────────────────────────────────────────────
export function StockRow({ b, index, onPress, subtitle }: { b: MarketBrand; index?: number; onPress: () => void; subtitle?: string }) {
  return (
    <Card index={index} onPress={onPress} style={s.row}>
      <Logo uri={b.logo} name={b.brand} size={42} />
      <View style={{ flex: 1, gap: 2 }}>
        <Txt v="title" numberOfLines={1}>
          {b.brand}
        </Txt>
        <Txt v="caption" numberOfLines={1}>
          {subtitle ?? `${b.ticker} · ${b.tokens} on Solana`}
        </Txt>
      </View>
      <Sparkline data={b.spark} width={56} height={24} thickness={1.6} />
      <View style={{ alignItems: 'flex-end', minWidth: 78, gap: 2 }}>
        <Txt v="number">{price(b.price)}</Txt>
        <Change pct={b.change24hPct} />
      </View>
    </Card>
  )
}

// ── Mover card (horizontal strip) ───────────────────────────────────────────
export function MoverCard({ b, onPress }: { b: MarketBrand; onPress: () => void }) {
  const wk = weekChange(b.spark)
  return (
    <Pressy onPress={onPress} style={s.mover} accessibilityLabel={`${b.brand}, ${price(b.price)}`}>
      <View style={s.moverHead}>
        <Logo uri={b.logo} name={b.brand} size={32} />
        <Change pct={b.change24hPct} solid />
      </View>
      <View>
        <Txt v="caption">{b.ticker}</Txt>
        <Txt v="number" style={{ fontSize: 18 }}>
          {price(b.price)}
        </Txt>
      </View>
      <Sparkline data={b.spark} width={120} height={34} />
      <Txt v="caption">{wk == null ? '7 days' : `${wk >= 0 ? '+' : ''}${wk.toFixed(1)}% this week`}</Txt>
    </Pressy>
  )
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14 },
  change: { flexDirection: 'row', alignItems: 'center', gap: 2, borderRadius: radius.pill, paddingHorizontal: 6, paddingVertical: 2, alignSelf: 'flex-end' },
  changeText: { fontFamily: fonts.displayMedium, fontSize: 12 },
  mover: { width: 152, backgroundColor: colors.card, borderRadius: radius.lg, padding: 14, gap: 10, borderWidth: 1, borderColor: colors.border },
  moverHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
})
