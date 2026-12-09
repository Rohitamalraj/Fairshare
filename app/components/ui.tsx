// Shared UI building blocks: typography, springy pressables with haptics, cards that ease in, tiles, rows,
// badges, segmented pills and skeleton loaders. Every screen composes these so the app feels consistent.
import Ionicons from '@expo/vector-icons/Ionicons'
import * as Haptics from 'expo-haptics'
import React, { PropsWithChildren, useEffect } from 'react'
import { ActivityIndicator, Pressable, PressableProps, StyleProp, StyleSheet, Text, TextProps, View, ViewStyle } from 'react-native'
import Animated, {
  FadeInDown,
  LinearTransition,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSpring,
  withTiming,
} from 'react-native-reanimated'
import { colors, fonts, radius, type } from '@/constants/theme'

export type IconName = React.ComponentProps<typeof Ionicons>['name']
export { Ionicons }

// ── Text ────────────────────────────────────────────────────────────────────
export function Txt({ v = 'body', style, ...p }: TextProps & { v?: keyof typeof type }) {
  return <Text {...p} style={[type[v], style]} />
}

// ── Press feedback: spring scale-down + light haptic ───────────────────────
const SPRING = { damping: 18, stiffness: 320, mass: 0.6 }
const AnimatedPressable = Animated.createAnimatedComponent(Pressable)

export function Pressy({
  children,
  style,
  haptic = true,
  scaleTo = 0.97,
  onPress,
  disabled,
  ...p
}: PressableProps & { style?: StyleProp<ViewStyle>; haptic?: boolean; scaleTo?: number }) {
  const s = useSharedValue(1)
  const a = useAnimatedStyle(() => ({ transform: [{ scale: s.value }] }))
  return (
    <AnimatedPressable
      {...p}
      disabled={disabled}
      onPressIn={(e) => {
        s.value = withSpring(scaleTo, SPRING)
        p.onPressIn?.(e)
      }}
      onPressOut={(e) => {
        s.value = withSpring(1, SPRING)
        p.onPressOut?.(e)
      }}
      onPress={(e) => {
        if (haptic) void Haptics.selectionAsync().catch(() => {})
        onPress?.(e)
      }}
      style={[style, a, disabled && { opacity: 0.5 }]}
    >
      {children}
    </AnimatedPressable>
  )
}

// ── Buttons ─────────────────────────────────────────────────────────────────
type ButtonKind = 'primary' | 'secondary' | 'ghost' | 'danger'
export function Button({
  title,
  onPress,
  kind = 'primary',
  icon,
  loading,
  disabled,
  style,
  small,
}: {
  title: string
  onPress?: () => void
  kind?: ButtonKind
  icon?: IconName
  loading?: boolean
  disabled?: boolean
  style?: StyleProp<ViewStyle>
  small?: boolean
}) {
  const k = BUTTON[kind]
  return (
    <Pressy
      accessibilityRole="button"
      accessibilityLabel={title}
      onPress={onPress}
      disabled={disabled || loading}
      style={[s.btn, small && s.btnSmall, { backgroundColor: k.bg }, kind === 'secondary' && { borderColor: colors.border }, style]}
    >
      {loading ? (
        <ActivityIndicator color={k.fg} />
      ) : (
        <View style={s.btnRow}>
          {icon ? <Ionicons name={icon} size={small ? 16 : 18} color={k.fg} /> : null}
          <Text style={[s.btnText, small && { fontSize: 14 }, { color: k.fg }]}>{title}</Text>
        </View>
      )}
    </Pressy>
  )
}
const BUTTON: Record<ButtonKind, { bg: string; fg: string }> = {
  primary: { bg: colors.primary, fg: colors.onPrimary },
  secondary: { bg: colors.card, fg: colors.text },
  ghost: { bg: 'transparent', fg: colors.primaryDeep },
  danger: { bg: colors.avoidBg, fg: colors.avoid },
}

// ── Cards that ease in (staggered by index) ─────────────────────────────────
export function Card({
  children,
  style,
  index = 0,
  onPress,
  tone,
}: PropsWithChildren<{ style?: StyleProp<ViewStyle>; index?: number; onPress?: () => void; tone?: string }>) {
  const body = [s.card, tone ? { backgroundColor: tone } : null, style]
  const entering = FadeInDown.delay(Math.min(index, 8) * 55)
    .duration(380)
    .springify()
    .damping(20)
  return (
    <Animated.View entering={entering} layout={LinearTransition.springify().damping(20)}>
      {onPress ? (
        <Pressy onPress={onPress} style={body} scaleTo={0.985}>
          {children}
        </Pressy>
      ) : (
        <View style={body}>{children}</View>
      )}
    </Animated.View>
  )
}

/** Fades content in; wrap any block that appears after loading. */
export function FadeIn({ children, delay = 0, style }: PropsWithChildren<{ delay?: number; style?: StyleProp<ViewStyle> }>) {
  return (
    <Animated.View entering={FadeInDown.delay(delay).duration(360)} style={style}>
      {children}
    </Animated.View>
  )
}

// ── Quick action tile (icon over label) ─────────────────────────────────────
export function Tile({ icon, label, onPress, accent }: { icon: IconName; label: string; onPress: () => void; accent?: boolean }) {
  return (
    <Pressy onPress={onPress} style={[s.tile, accent && { backgroundColor: colors.primary }]} accessibilityLabel={label}>
      <Ionicons name={icon} size={22} color={accent ? colors.onPrimary : colors.primaryDeep} />
      <Text style={[s.tileText, accent && { color: colors.onPrimary }]}>{label}</Text>
    </Pressy>
  )
}

// ── Monogram avatar with a pastel colour picked from the name ───────────────
const PASTELS = ['#E9E4FF', '#DFF3FF', '#FFE6EC', '#E2F7E8', '#FFF1D9', '#E8EEFF', '#F3E6FF']
const INKS = ['#5A4BD6', '#1D6FA3', '#B23A5E', '#1E7D45', '#9A5B00', '#3653C9', '#7A3FB8']
export function Avatar({ name, size = 40 }: { name: string; size?: number }) {
  let h = 0
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) >>> 0
  const i = h % PASTELS.length
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: PASTELS[i], alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ fontFamily: fonts.bold, fontSize: size * 0.42, color: INKS[i] }}>{name.replace(/[^A-Za-z0-9]/g, '').charAt(0).toUpperCase() || '?'}</Text>
    </View>
  )
}

// ── List row ────────────────────────────────────────────────────────────────
export function Row({
  title,
  subtitle,
  right,
  avatar,
  leading,
  icon,
  onPress,
  index = 0,
  chevron = !!onPress,
}: {
  title: string
  subtitle?: string
  right?: React.ReactNode
  avatar?: string
  leading?: React.ReactNode
  icon?: IconName
  onPress?: () => void
  index?: number
  chevron?: boolean
}) {
  return (
    <Card index={index} onPress={onPress} style={s.row}>
      {leading ?? (avatar ? <Avatar name={avatar} /> : null)}
      {icon ? (
        <View style={s.rowIcon}>
          <Ionicons name={icon} size={20} color={colors.primaryDeep} />
        </View>
      ) : null}
      <View style={{ flex: 1, gap: 2 }}>
        <Txt v="title" numberOfLines={1}>
          {title}
        </Txt>
        {subtitle ? (
          <Txt v="muted" numberOfLines={2}>
            {subtitle}
          </Txt>
        ) : null}
      </View>
      {right}
      {chevron ? <Ionicons name="chevron-forward" size={18} color={colors.faint} /> : null}
    </Card>
  )
}

// ── Badge ───────────────────────────────────────────────────────────────────
export function Badge({ text, fg, bg, icon }: { text: string; fg: string; bg: string; icon?: IconName }) {
  return (
    <View style={[s.badge, { backgroundColor: bg }]}>
      {icon ? <Ionicons name={icon} size={13} color={fg} /> : null}
      <Text style={[s.badgeText, { color: fg }]}>{text}</Text>
    </View>
  )
}

// ── Segmented pills ─────────────────────────────────────────────────────────
export function Pills<T extends string | number>({
  options,
  value,
  onChange,
  label,
  dark,
}: {
  options: { value: T; label: string }[]
  value: T
  onChange: (v: T) => void
  label?: (v: T) => string
  dark?: boolean
}) {
  return (
    <View style={[s.pills, dark && { backgroundColor: 'rgba(0,0,0,0.45)' }]}>
      {options.map((o) => {
        const on = o.value === value
        return (
          <Pressy
            key={String(o.value)}
            onPress={() => onChange(o.value)}
            style={[s.pill, on && { backgroundColor: dark ? colors.lime : colors.ink }]}
            accessibilityLabel={label ? label(o.value) : o.label}
            accessibilityState={{ selected: on }}
          >
            <Text style={[s.pillText, { color: on ? (dark ? colors.ink : '#fff') : dark ? '#fff' : colors.muted }]}>{o.label}</Text>
          </Pressy>
        )
      })}
    </View>
  )
}

// ── Section header ──────────────────────────────────────────────────────────
export function Section({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) {
  return (
    <View style={s.section}>
      <Txt v="h2">{title}</Txt>
      {action ? (
        <Pressable onPress={onAction} hitSlop={10}>
          <Text style={s.link}>{action}</Text>
        </Pressable>
      ) : null}
    </View>
  )
}

// ── Skeleton loader: soft pulsing blocks instead of a spinner ───────────────
export function Skeleton({ height = 72, style }: { height?: number; style?: StyleProp<ViewStyle> }) {
  const o = useSharedValue(0.55)
  useEffect(() => {
    o.value = withRepeat(withTiming(1, { duration: 750 }), -1, true)
  }, [o])
  const a = useAnimatedStyle(() => ({ opacity: o.value }))
  return <Animated.View style={[{ height, borderRadius: radius.lg, backgroundColor: colors.tile }, a, style]} />
}

export function Loading({ text, blocks = 3 }: { text?: string; blocks?: number }) {
  return (
    <View style={{ gap: 12 }}>
      {text ? <Txt v="muted" style={{ textAlign: 'center' }}>{text}</Txt> : null}
      {Array.from({ length: blocks }, (_, i) => (
        <Skeleton key={i} height={i === 0 ? 110 : 72} />
      ))}
    </View>
  )
}

export function ErrorNote({ message }: { message: string }) {
  return (
    <Card tone={colors.avoidBg} style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
      <Ionicons name="cloud-offline-outline" size={20} color={colors.avoid} />
      <Txt style={{ color: colors.avoid, flex: 1 }}>{message} Pull down to try again.</Txt>
    </Card>
  )
}

const s = StyleSheet.create({
  btn: { borderWidth: 1, borderColor: 'transparent', borderRadius: radius.pill, paddingVertical: 15, paddingHorizontal: 18, alignItems: 'center', justifyContent: 'center', minHeight: 52 },
  btnSmall: { paddingVertical: 10, minHeight: 40, borderRadius: radius.sm },
  btnRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  btnText: { fontFamily: fonts.display, fontSize: 16, letterSpacing: -0.2 },
  card: { backgroundColor: colors.card, borderRadius: radius.lg, padding: 16, gap: 10, borderWidth: 1, borderColor: colors.border },
  tile: { flex: 1, backgroundColor: colors.tile, borderRadius: radius.md, paddingVertical: 14, alignItems: 'center', gap: 6 },
  tileText: { fontFamily: fonts.semibold, fontSize: 12, color: colors.text },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14 },
  rowIcon: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 4 },
  badgeText: { fontFamily: fonts.bold, fontSize: 12 },
  pills: { flexDirection: 'row', backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: radius.pill, padding: 4, gap: 2, alignSelf: 'flex-start' },
  pill: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: radius.pill },
  pillShadow: { shadowColor: '#2A1F66', shadowOpacity: 0.08, shadowRadius: 6, shadowOffset: { width: 0, height: 2 }, elevation: 2 },
  pillText: { fontFamily: fonts.displayMedium, fontSize: 14 },
  section: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginTop: 8 },
  link: { fontFamily: fonts.semibold, fontSize: 14, color: colors.primaryDeep },
})
