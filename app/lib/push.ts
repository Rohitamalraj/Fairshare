// Push notifications: Firebase device token → our server, which sends weekly "fair price now" alerts.
// Tapping an alert opens that stock's verdict with the amount prefilled.
import * as Notifications from 'expo-notifications'
import { router } from 'expo-router'
import { useEffect } from 'react'
import { Platform } from 'react-native'
import { api } from '@/lib/api'

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
})

async function ensureChannel() {
  if (Platform.OS === 'android')
    await Notifications.setNotificationChannelAsync('fair-sip', {
      name: 'Fair SIP alerts',
      description: 'When a brand in your weekly plan is at a fair price, and buy receipts',
      importance: Notifications.AndroidImportance.HIGH,
    })
}

export async function pushPermission(): Promise<'granted' | 'denied' | 'undetermined'> {
  const p = await Notifications.getPermissionsAsync()
  return p.granted ? 'granted' : p.canAskAgain ? 'undetermined' : 'denied'
}

/** Asks for permission if needed, then registers this phone's Firebase token for the wallet. */
export async function enablePush(wallet: string, ask = true): Promise<boolean> {
  await ensureChannel()
  let granted = (await Notifications.getPermissionsAsync()).granted
  if (!granted && ask) granted = (await Notifications.requestPermissionsAsync()).granted
  if (!granted) return false
  const { data: token } = await Notifications.getDevicePushTokenAsync()
  await api.registerPush(wallet, String(token))
  return true
}

function openFrom(response: Notifications.NotificationResponse | null) {
  const d = response?.notification.request.content.data as { rwaId?: string; amount?: string } | undefined
  if (d?.rwaId) router.push({ pathname: '/verdict/[rwaId]', params: { rwaId: d.rwaId, ...(d.amount ? { amount: d.amount } : {}) } })
}

/** Mount once: re-registers silently when permission already exists, and routes notification taps. */
export function usePushBridge(wallet?: string) {
  useEffect(() => {
    if (wallet) void enablePush(wallet, false).catch(() => {})
  }, [wallet])
  useEffect(() => {
    void Notifications.getLastNotificationResponseAsync().then(openFrom).catch(() => {})
    const sub = Notifications.addNotificationResponseReceivedListener(openFrom)
    return () => sub.remove()
  }, [])
}
