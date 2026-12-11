// Floating ink tab bar: Markets · Fair SIP · [Snap] · Insights · Portfolio.
// The centre Snap button is a raised lime disc that opens the camera.
import { router, Tabs } from 'expo-router'
import React, { ComponentProps, useEffect } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { IconName, Ionicons, Pressy } from '@/components/ui'
import { colors, fonts } from '@/constants/theme'
import { useSeekerWallet } from '@/components/seeker-wallet-provider'
import { usePushBridge } from '@/lib/push'
import { useSession } from '@/components/session-provider'
import AsyncStorage from '@react-native-async-storage/async-storage'
import { ONBOARDED_KEY } from '@/lib/onboarding'

type BottomTabBarProps = Parameters<NonNullable<ComponentProps<typeof Tabs>['tabBar']>>[0]

type Item = { label: string; icon: IconName; iconOn: IconName; route: string }
const LEFT: Item[] = [
  { label: 'Markets', icon: 'pulse-outline', iconOn: 'pulse', route: 'index' },
  { label: 'Fair SIP', icon: 'calendar-outline', iconOn: 'calendar', route: 'sip' },
]
const RIGHT: Item[] = [
  { label: 'Insights', icon: 'shield-checkmark-outline', iconOn: 'shield-checkmark', route: 'insights' },
  { label: 'Portfolio', icon: 'briefcase-outline', iconOn: 'briefcase', route: 'portfolio' },
]

function TabBar({ state, navigateToTab }: BottomTabBarProps) {
  const insets = useSafeAreaInsets()
  const current = state.routes[state.index]?.name

  const tab = (it: Item) => {
    const on = it.route === current
    return (
      <Pressy
        key={it.label}
        style={s.item}
        scaleTo={0.9}
        accessibilityRole="tab"
        accessibilityLabel={it.label}
        accessibilityState={{ selected: on }}
        onPress={() => {
          const route = state.routes.find((r: { name: string; key: string }) => r.name === it.route)
          if (route && !on) navigateToTab(route.key)
        }}
      >
        <Ionicons name={on ? it.iconOn : it.icon} size={21} color={on ? colors.lime : colors.muted} />
        <Text style={[s.label, { color: on ? '#fff' : colors.muted }]}>{it.label}</Text>
      </Pressy>
    )
  }

  return (
    <View style={[s.wrap, { paddingBottom: Math.max(insets.bottom, 10) }]} pointerEvents="box-none">
      <View style={s.bar}>
        {LEFT.map(tab)}
        <Pressy style={s.snap} scaleTo={0.9} onPress={() => router.push('/snap')} accessibilityRole="button" accessibilityLabel="Snap a product">
          <Ionicons name="scan" size={26} color={colors.ink} />
        </Pressy>
        {RIGHT.map(tab)}
      </View>
    </View>
  )
}

export default function TabsLayout() {
  const { account } = useSeekerWallet()
  const { signedIn } = useSession()
  usePushBridge(signedIn ? account?.address : undefined)
  // First launch: show the welcome once.
  useEffect(() => {
    void AsyncStorage.getItem(ONBOARDED_KEY).then((v) => {
      if (!v) router.push('/welcome')
    })
  }, [])
  return (
    <Tabs tabBar={(p) => <TabBar {...p} />} screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: colors.bg } }}>
      <Tabs.Screen name="index" />
      <Tabs.Screen name="sip" />
      <Tabs.Screen name="insights" />
      <Tabs.Screen name="portfolio" />
    </Tabs>
  )
}

const s = StyleSheet.create({
  wrap: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 14 },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.raised,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: '#2E2E33',
    borderRadius: 999,
    paddingVertical: 8,
    paddingHorizontal: 6,
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 10,
  },
  item: { flex: 1, alignItems: 'center', gap: 2, paddingVertical: 4 },
  label: { fontFamily: fonts.semibold, fontSize: 10 },
  snap: {
    width: 62,
    height: 62,
    borderRadius: 31,
    backgroundColor: colors.lime,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: -30,
    marginHorizontal: 4,
    borderWidth: 5,
    borderColor: colors.bg,
  },
})
