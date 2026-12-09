import { Stack } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import 'react-native-reanimated'
import { AppProviders } from '@/components/app-providers'

export default function RootLayout() {
  return (
    <AppProviders>
      <Stack>
        <Stack.Screen name="index" options={{ headerShown: false }} />
        <Stack.Screen name="snap" options={{ title: 'Snap' }} />
        <Stack.Screen name="verdict/[rwaId]" options={{ title: 'Verdict', headerBackTitle: 'Back' }} />
        <Stack.Screen name="sip" options={{ title: 'My Fair SIP' }} />
        <Stack.Screen name="proof" options={{ title: 'Why the token matters' }} />
      </Stack>
      <StatusBar style="auto" />
    </AppProviders>
  )
}
