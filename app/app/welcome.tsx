// First-run welcome: what Fairshare does in three screens, then an honest eligibility check before entering.
import AsyncStorage from '@react-native-async-storage/async-storage'
import { Href, router } from 'expo-router'
import React, { useRef, useState } from 'react'
import { NativeScrollEvent, NativeSyntheticEvent, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Button, IconName, Ionicons, Pressy, Txt } from '@/components/ui'
import { colors, radius } from '@/constants/theme'
import { AVAILABILITY, NOT_ADVICE } from '@/constants/legal'
import { ONBOARDED_KEY } from '@/lib/onboarding'


const PAGES: { icon: IconName; kicker: string; title: string; body: string }[] = [
  {
    icon: 'scan',
    kicker: 'SNAP IT',
    title: 'Point at anything you buy.',
    body: 'A Coke, your sneakers, your laptop. Fairshare recognises the brand and finds the company’s stock on Solana.',
  },
  {
    icon: 'shield-checkmark',
    kicker: 'CHECK IT',
    title: 'Never overpay for the wrong token.',
    body: 'The same stock often has several tokens. We compare every one with live quotes and tell you Fair, Caution or Avoid, in plain words.',
  },
  {
    icon: 'repeat',
    kicker: 'OWN IT',
    title: 'Buy with one signature. Or every week.',
    body: 'Your own wallet signs every trade; we never hold your money. Set a weekly Fair SIP and we’ll ping you when the price is fair.',
  },
]

export default function Welcome() {
  const { width } = useWindowDimensions()
  const ref = useRef<React.ComponentRef<typeof ScrollView>>(null)
  const [page, setPage] = useState(0)
  const [eligible, setEligible] = useState(false)
  const last = PAGES.length // the eligibility page comes after the feature pages

  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => setPage(Math.round(e.nativeEvent.contentOffset.x / width))
  const go = (i: number) => ref.current?.scrollTo({ x: i * width, animated: true })

  async function finish() {
    await AsyncStorage.setItem(ONBOARDED_KEY, new Date().toISOString())
    if (router.canGoBack()) router.back()
    else router.replace('/' as Href)
  }

  return (
    <SafeAreaView style={s.root}>
      <View style={s.top}>
        <Txt v="h2">
          fairshare<Txt v="h2" style={{ color: colors.lime }}>.</Txt>
        </Txt>
        {page < last ? (
          <Pressy onPress={() => go(last)} haptic={false} accessibilityLabel="Skip to the last step">
            <Txt v="title" style={{ color: colors.muted }}>
              Skip
            </Txt>
          </Pressy>
        ) : null}
      </View>

      <ScrollView ref={ref} horizontal pagingEnabled showsHorizontalScrollIndicator={false} onMomentumScrollEnd={onScroll} style={{ flex: 1 }}>
        {PAGES.map((p) => (
          <View key={p.kicker} style={[s.page, { width }]}>
            <View style={s.badge}>
              <Ionicons name={p.icon} size={44} color={colors.ink} />
            </View>
            <Txt v="label" style={{ color: colors.lime }}>
              {p.kicker}
            </Txt>
            <Txt v="display">{p.title}</Txt>
            <Txt v="body" style={{ color: colors.muted, fontSize: 17, lineHeight: 25 }}>
              {p.body}
            </Txt>
          </View>
        ))}
        <View style={[s.page, { width }]}>
          <Txt v="label" style={{ color: colors.lime }}>
            ONE LAST THING
          </Txt>
          <Txt v="h1">Is this available where you live?</Txt>
          <Txt v="muted">{AVAILABILITY}</Txt>
          <Txt v="muted">{NOT_ADVICE}</Txt>
          <Pressy onPress={() => setEligible((x) => !x)} style={[s.check, eligible && { borderColor: colors.lime }]} accessibilityRole="checkbox" accessibilityState={{ checked: eligible }}>
            <View style={[s.box, eligible && { backgroundColor: colors.lime, borderColor: colors.lime }]}>
              {eligible ? <Ionicons name="checkmark" size={16} color={colors.ink} /> : null}
            </View>
            <Txt style={{ flex: 1 }}>I’m not a US person, and tokenized stocks are allowed where I live.</Txt>
          </Pressy>
        </View>
      </ScrollView>

      <View style={s.bottom}>
        <View style={s.dots}>
          {[...PAGES, null].map((_, i) => (
            <View key={i} style={[s.dot, i === page && s.dotOn]} />
          ))}
        </View>
        {page < last ? (
          <Button title="Next" icon="arrow-forward" onPress={() => go(page + 1)} />
        ) : (
          <Button title="Start exploring" icon="arrow-forward" disabled={!eligible} onPress={() => void finish()} />
        )}
      </View>
    </SafeAreaView>
  )
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 24, paddingVertical: 12 },
  page: { paddingHorizontal: 24, paddingTop: 36, gap: 16 },
  badge: { width: 96, height: 96, borderRadius: 30, backgroundColor: colors.lime, alignItems: 'center', justifyContent: 'center', marginBottom: 12 },
  check: { flexDirection: 'row', gap: 12, alignItems: 'center', padding: 16, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card, marginTop: 8 },
  box: { width: 24, height: 24, borderRadius: 7, borderWidth: 2, borderColor: colors.faint, alignItems: 'center', justifyContent: 'center' },
  bottom: { padding: 24, gap: 14 },
  dots: { flexDirection: 'row', gap: 6, justifyContent: 'center' },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.tile },
  dotOn: { width: 22, backgroundColor: colors.lime },
})
