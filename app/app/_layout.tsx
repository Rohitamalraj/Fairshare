import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
  Inter_800ExtraBold,
  useFonts,
} from '@expo-google-fonts/inter'
import { SpaceGrotesk_500Medium, SpaceGrotesk_700Bold } from '@expo-google-fonts/space-grotesk'
import { ErrorBoundaryProps, Href, router, Stack } from 'expo-router'
import * as SplashScreen from 'expo-splash-screen'
import { StatusBar } from 'expo-status-bar'
import { useEffect } from 'react'
import { Pressable, Text, View } from 'react-native'
import 'react-native-reanimated'
import { AppProviders } from '@/components/app-providers'
import { colors, fonts } from '@/constants/theme'

void SplashScreen.preventAutoHideAsync().catch(() => {})

/** Shown instead of a blank screen if anything below throws while rendering. No wallet action is ever in flight here. */
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg, padding: 28, justifyContent: 'center', gap: 14 }}>
      <Text style={{ color: colors.lime, fontFamily: fonts.displayMedium, fontSize: 12, letterSpacing: 0.8 }}>SOMETHING BROKE</Text>
      <Text style={{ color: colors.text, fontFamily: fonts.display, fontSize: 28, lineHeight: 33 }}>This screen hit an error.</Text>
      <Text style={{ color: colors.muted, fontFamily: fonts.regular, fontSize: 15, lineHeight: 21 }}>
        Your money is safe: Fairshare never holds funds, and nothing is signed without your wallet. Try again, or go back to Markets.
      </Text>
      <Text style={{ color: colors.faint, fontFamily: fonts.regular, fontSize: 12 }} numberOfLines={3}>
        {error.message}
      </Text>
      <Pressable onPress={() => void retry()} style={{ backgroundColor: colors.lime, borderRadius: 999, paddingVertical: 15, alignItems: 'center', marginTop: 8 }}>
        <Text style={{ color: colors.ink, fontFamily: fonts.semibold, fontSize: 16 }}>Try again</Text>
      </Pressable>
      <Pressable onPress={() => router.replace('/' as Href)} style={{ paddingVertical: 12, alignItems: 'center' }}>
        <Text style={{ color: colors.muted, fontFamily: fonts.semibold, fontSize: 15 }}>Back to Markets</Text>
      </Pressable>
    </View>
  )
}

export default function RootLayout() {
  const [loaded, error] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
    Inter_800ExtraBold,
    SpaceGrotesk_500Medium,
    SpaceGrotesk_700Bold,
  })
  useEffect(() => {
    if (loaded || error) void SplashScreen.hideAsync().catch(() => {})
  }, [loaded, error])
  if (!loaded && !error) return null // keep the splash up until fonts are ready (no flash of system font)

  return (
    <AppProviders>
      <Stack
        screenOptions={{
          animation: 'slide_from_right',
          headerShadowVisible: false,
          headerStyle: { backgroundColor: colors.bg },
          headerTintColor: colors.text,
          headerTitleStyle: { fontFamily: fonts.bold, fontSize: 18 },
          contentStyle: { backgroundColor: colors.bg },
          headerBackButtonDisplayMode: 'minimal',
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="snap" options={{ headerShown: false, animation: 'fade_from_bottom', presentation: 'fullScreenModal' }} />
        <Stack.Screen name="verdict/[rwaId]" options={{ title: '' }} />
        <Stack.Screen name="proof/[rwaId]" options={{ title: '' }} />
        <Stack.Screen name="holding/[mint]" options={{ title: '' }} />
        <Stack.Screen name="settings" options={{ title: 'Settings' }} />
        <Stack.Screen name="welcome" options={{ headerShown: false, presentation: 'fullScreenModal', animation: 'fade', gestureEnabled: false }} />
      </Stack>
      <StatusBar style="light" />
    </AppProviders>
  )
}
