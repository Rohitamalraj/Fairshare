import { CameraView, useCameraPermissions } from 'expo-camera'
import * as Haptics from 'expo-haptics'
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator'
import { Href, router, useLocalSearchParams } from 'expo-router'
import React, { useEffect, useRef, useState } from 'react'
import { Image, ScrollView, StyleSheet, View } from 'react-native'
import Animated, { FadeIn as RFadeIn, useAnimatedStyle, useSharedValue, withRepeat, withSequence, withSpring, withTiming } from 'react-native-reanimated'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Badge, Button, Card, FadeIn, Ionicons, Pills, Pressy, Row, Skeleton, Txt } from '@/components/ui'
import { colors, radius } from '@/constants/theme'
import { api, SnapResult } from '@/lib/api'
import { Logo, useMarket } from '@/components/market'

type Mode = 'product' | 'receipt'

type Peer = { brand: string; rwaId: string; why: string }
const P = {
  nike: { brand: 'Nike', rwaId: 'nike', why: 'Sportswear' },
  pg: { brand: 'Procter & Gamble', rwaId: 'procter-gamble', why: 'Household & personal care' },
  jnj: { brand: 'Johnson & Johnson', rwaId: 'johnson-johnson', why: 'Health & personal care' },
  coke: { brand: 'Coca-Cola', rwaId: 'coca-cola', why: 'Drinks' },
  pepsi: { brand: 'PepsiCo', rwaId: 'pepsico', why: 'Drinks & snacks' },
  apple: { brand: 'Apple', rwaId: 'apple', why: 'Consumer tech' },
  nvidia: { brand: 'NVIDIA', rwaId: 'nvidia', why: 'Chips' },
  amd: { brand: 'AMD', rwaId: 'amd', why: 'Chips' },
  mcd: { brand: "McDonald's", rwaId: 'mcdonald-s', why: 'Fast food' },
  sbux: { brand: 'Starbucks', rwaId: 'starbucks', why: 'Restaurants & coffee' },
  walmart: { brand: 'Walmart', rwaId: 'walmart', why: 'Retail' },
  amazon: { brand: 'Amazon', rwaId: 'amazon', why: 'Retail' },
} satisfies Record<string, Peer>

// Brands with no Solana token → listed peers in the same category.
const PEERS: [RegExp, Peer[]][] = [
  [/puma|adidas|reebok|asics|skechers|new balance|under armour|fila|decathlon/, [P.nike]],
  [/colgate|unilever|dove|hul|dabur|himalaya|nivea|l'?or[eé]al|patanjali/, [P.pg, P.jnj]],
  [/nestl|cadbury|mondelez|britannia|parle|amul|haldiram|red bull|monster/, [P.pepsi, P.coke]],
  [/samsung|xiaomi|oneplus|sony|lg|oppo|vivo|realme|bang|boat|jbl|bose/, [P.apple]],
  [/intel|qualcomm|mediatek|arm\b/, [P.nvidia, P.amd]],
  [/kfc|burger king|domino|pizza hut|subway|taco bell|wendy|chipotle|haldiram'?s restaurant|barbeque/, [P.mcd, P.sbux]],
  [/croma|reliance|flipkart|dmart|big ?bazaar|tata|ikea|target/, [P.walmart, P.amazon]],
]
const DEFAULT_PEERS = [P.apple, P.nike, P.coke]

function suggestFor(names: string[]): Peer[] {
  const out: Peer[] = []
  for (const n of names) {
    const hit = PEERS.find(([re]) => re.test(n.toLowerCase()))
    for (const p of hit?.[1] ?? []) if (!out.some((o) => o.rwaId === p.rwaId)) out.push(p)
  }
  return (out.length ? out : DEFAULT_PEERS).slice(0, 3)
}

/** Corner brackets that gently breathe, to frame the product. */
function Frame() {
  const k = useSharedValue(1)
  useEffect(() => {
    k.value = withRepeat(withSequence(withTiming(1.03, { duration: 1100 }), withTiming(1, { duration: 1100 })), -1)
  }, [k])
  const a = useAnimatedStyle(() => ({ transform: [{ scale: k.value }] }))
  return (
    <Animated.View pointerEvents="none" style={[s.frame, a]}>
      <View style={[s.corner, { top: 0, left: 0, borderTopWidth: 4, borderLeftWidth: 4, borderTopLeftRadius: 22 }]} />
      <View style={[s.corner, { top: 0, right: 0, borderTopWidth: 4, borderRightWidth: 4, borderTopRightRadius: 22 }]} />
      <View style={[s.corner, { bottom: 0, left: 0, borderBottomWidth: 4, borderLeftWidth: 4, borderBottomLeftRadius: 22 }]} />
      <View style={[s.corner, { bottom: 0, right: 0, borderBottomWidth: 4, borderRightWidth: 4, borderBottomRightRadius: 22 }]} />
    </Animated.View>
  )
}

export default function SnapScreen() {
  const params = useLocalSearchParams<{ mode?: string }>()
  const [perm, requestPerm] = useCameraPermissions()
  const cam = useRef<CameraView>(null)
  const [mode, setMode] = useState<Mode>(params.mode === 'receipt' ? 'receipt' : 'product')
  const [busy, setBusy] = useState(false)
  const [photo, setPhoto] = useState<string | null>(null)
  const [result, setResult] = useState<SnapResult | null>(null)
  const [error, setError] = useState<string | null>(null)
  const market = useMarket()
  const logoOf = (rwaId: string) => market.data?.brands.find((x) => x.rwaId === rwaId)?.logo
  const shutter = useSharedValue(1)
  const shutterStyle = useAnimatedStyle(() => ({ transform: [{ scale: shutter.value }] }))

  async function capture() {
    if (!cam.current || busy) return
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {})
    shutter.value = withSequence(withTiming(0.86, { duration: 90 }), withSpring(1, { damping: 12 }))
    setBusy(true)
    setError(null)
    setResult(null)
    try {
      const shot = await cam.current.takePictureAsync({ quality: 0.8, skipProcessing: true })
      // ~768 px long edge keeps uploads small and fast
      const ctx = ImageManipulator.manipulate(shot.uri)
      ctx.resize(shot.width >= shot.height ? { width: 768 } : { height: 768 })
      const img = await (await ctx.renderAsync()).saveAsync({ compress: 0.7, format: SaveFormat.JPEG, base64: true })
      setPhoto(img.uri)
      if (!img.base64) throw new Error('Could not read the photo. Try again.')
      const r = await api.snap(img.base64, mode)
      void Haptics.notificationAsync(r.candidates.length ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Warning).catch(() => {})
      setResult(r)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  function reset() {
    setPhoto(null)
    setResult(null)
    setError(null)
  }

  const close = () => (router.canGoBack() ? router.back() : router.replace('/' as Href))
  const goVerdict = (rwaId: string) => router.replace({ pathname: '/verdict/[rwaId]', params: { rwaId } })

  if (!perm) return <View style={{ flex: 1, backgroundColor: colors.bg }} />
  if (!perm.granted) {
    return (
      <SafeAreaView style={[s.center, { padding: 24, gap: 14 }]}>
        <FadeIn style={{ alignItems: 'center', gap: 14 }}>
          <View style={s.bigIcon}>
            <Ionicons name="camera" size={30} color={colors.primaryDeep} />
          </View>
          <Txt v="h1" style={{ textAlign: 'center' }}>
            Snap what you use
          </Txt>
          <Txt v="muted" style={{ textAlign: 'center' }}>
            Point your camera at a product, logo or receipt and Fairshare finds the company. Photos are never stored.
          </Txt>
        </FadeIn>
        <Button title="Allow camera" icon="camera-outline" onPress={() => void requestPerm()} style={{ alignSelf: 'stretch' }} />
        <Button title="Search instead" kind="ghost" onPress={close} />
      </SafeAreaView>
    )
  }

  // Result view
  if (photo) {
    const cands = result?.candidates ?? []
    const top = cands[0]
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
        <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }}>
          <View style={s.resultHead}>
            <Pressy onPress={close} style={s.roundBtn} accessibilityLabel="Close">
              <Ionicons name="close" size={22} color={colors.text} />
            </Pressy>
            <Badge text={mode === 'receipt' ? 'Receipt' : 'Product'} fg={colors.primaryDeep} bg={colors.primarySoft} icon={mode === 'receipt' ? 'receipt-outline' : 'cube-outline'} />
          </View>
          <Animated.View entering={RFadeIn.duration(250)}>
            <Image source={{ uri: photo }} style={s.preview} resizeMode="cover" />
          </Animated.View>

          {busy ? (
            <View style={{ gap: 10 }}>
              <Txt v="muted" style={{ textAlign: 'center' }}>
                Recognising brands…
              </Txt>
              <Skeleton height={70} />
              <Skeleton height={70} />
            </View>
          ) : error ? (
            <Card tone={colors.avoidBg} style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
              <Ionicons name="alert-circle" size={20} color={colors.avoid} />
              <Txt style={{ color: colors.avoid, flex: 1 }}>{error}</Txt>
            </Card>
          ) : top ? (
            <>
              <FadeIn>
                <Txt v="caption">LOOKS LIKE</Txt>
                <Txt v="h1">{top.brand}</Txt>
                {top.detected.toLowerCase() !== top.brand.toLowerCase() ? (
                  <Txt v="muted">
                    Saw “{top.detected}”, which is part of {top.brand} ({top.ticker}).
                  </Txt>
                ) : null}
              </FadeIn>
              {cands.map((c, i) => (
                <Row
                  key={c.rwaId}
                  index={i + 1}
                  leading={<Logo uri={logoOf(c.rwaId)} name={c.brand} />}
                  title={c.brand}
                  subtitle={`${c.ticker} · ${c.tokens} token${c.tokens === 1 ? '' : 's'} on Solana`}
                  right={i === 0 ? <Badge text="Best match" fg={colors.primaryDeep} bg={colors.primarySoft} /> : undefined}
                  onPress={() => goVerdict(c.rwaId)}
                />
              ))}
            </>
          ) : result?.unmatched.length ? (
            <>
              <FadeIn>
                <Txt v="caption">FOUND</Txt>
                <Txt v="h1">{result.unmatched[0]}</Txt>
                <Txt v="muted">
                  {result.unmatched.slice(0, 3).join(', ')} {result.unmatched.length > 1 ? 'aren’t' : 'isn’t'} on Solana yet. You could own a similar
                  company instead:
                </Txt>
              </FadeIn>
              {suggestFor(result.unmatched).map((p, i) => (
                <Row key={p.rwaId} index={i + 1} leading={<Logo uri={logoOf(p.rwaId)} name={p.brand} />} title={p.brand} subtitle={p.why} onPress={() => goVerdict(p.rwaId)} />
              ))}
            </>
          ) : (
            <FadeIn>
              <Txt v="h1">No brand found</Txt>
              <Txt v="muted">Try again closer, with the logo in view.</Txt>
            </FadeIn>
          )}

          {!busy ? (
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 4 }}>
              <Button title="Snap again" icon="scan" onPress={reset} style={{ flex: 1 }} />
              <Button title="Search" kind="secondary" icon="search" onPress={close} style={{ flex: 1 }} />
            </View>
          ) : null}
        </ScrollView>
      </SafeAreaView>
    )
  }

  // Viewfinder
  return (
    <View style={{ flex: 1, backgroundColor: '#000' }}>
      <CameraView ref={cam} style={StyleSheet.absoluteFill} facing="back" />
      <Frame />
      <SafeAreaView style={s.overlay} edges={['top', 'bottom']}>
        <View style={s.topBar}>
          <Pressy onPress={close} style={s.glassBtn} accessibilityLabel="Close camera">
            <Ionicons name="close" size={22} color="#fff" />
          </Pressy>
          <Pills
            dark
            value={mode}
            onChange={setMode}
            options={[
              { value: 'product', label: 'Product' },
              { value: 'receipt', label: 'Receipt' },
            ]}
          />
          <View style={{ width: 42 }} />
        </View>
        <View style={s.bottom}>
          <View style={s.hint}>
            <Txt v="caption" style={{ color: '#fff' }}>
              {mode === 'product' ? 'Point at a product, logo or store' : 'Fit the whole receipt in the frame'}
            </Txt>
          </View>
          <Pressy onPress={() => void capture()} haptic={false} scaleTo={0.92} accessibilityLabel="Take photo">
            <Animated.View style={[s.shutter, shutterStyle]}>
              <View style={s.shutterInner} />
            </Animated.View>
          </Pressy>
        </View>
      </SafeAreaView>
    </View>
  )
}

const s = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bg },
  bigIcon: { width: 72, height: 72, borderRadius: 36, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  resultHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  roundBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center' },
  preview: { width: '100%', aspectRatio: 4 / 3, borderRadius: radius.lg, backgroundColor: colors.tile },
  overlay: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, justifyContent: 'space-between' },
  topBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingTop: 8 },
  glassBtn: { width: 42, height: 42, borderRadius: 21, backgroundColor: 'rgba(0,0,0,0.45)', alignItems: 'center', justifyContent: 'center' },
  frame: { position: 'absolute', top: '24%', left: '12%', right: '12%', height: '38%' },
  corner: { position: 'absolute', width: 44, height: 44, borderColor: colors.lime },
  bottom: { alignItems: 'center', gap: 18, paddingBottom: 24 },
  hint: { backgroundColor: 'rgba(0,0,0,0.45)', paddingHorizontal: 14, paddingVertical: 7, borderRadius: radius.pill },
  shutter: { width: 80, height: 80, borderRadius: 40, borderWidth: 4, borderColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  shutterInner: { width: 62, height: 62, borderRadius: 31, backgroundColor: colors.lime },
})
