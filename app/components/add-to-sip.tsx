// "Add to weekly Fair SIP" on the verdict screen: pick a weekly amount; shows the current amount if already added.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import * as Haptics from 'expo-haptics'
import { router } from 'expo-router'
import React from 'react'
import { ActivityIndicator, StyleSheet, View } from 'react-native'
import { useSeekerWallet } from '@/components/seeker-wallet-provider'
import { useSession } from '@/components/session-provider'
import { Card, Ionicons, Pills, Pressy, Txt } from '@/components/ui'
import { colors } from '@/constants/theme'
import { api } from '@/lib/api'

const WEEKLY = [5, 10, 20, 50]

export function AddToSip({ rwaId, brand }: { rwaId: string; brand: string }) {
  const { account } = useSeekerWallet()
  const { signedIn } = useSession()
  const qc = useQueryClient()
  const wallet = account?.address
  const basket = useQuery({ queryKey: ['basket', wallet], queryFn: () => api.basket(wallet!), enabled: signedIn, staleTime: 30_000 })
  const current = basket.data?.items.find((i) => i.rwaId === rwaId)
  const add = useMutation({
    mutationFn: (weeklyUsd: number) => api.addToSip(wallet!, rwaId, weeklyUsd),
    onSuccess: () => {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {})
      return qc.invalidateQueries({ queryKey: ['basket'] })
    },
  })

  if (!wallet || !signedIn) return null // the Buy box above offers sign-in

  return (
    <Card index={2}>
      <View style={s.head}>
        <View style={s.icon}>
          <Ionicons name="repeat" size={20} color={colors.primaryDeep} />
        </View>
        <View style={{ flex: 1 }}>
          <Txt v="title">{current ? `In your Fair SIP · $${current.weeklyUsd}/week` : `Buy ${brand} every week`}</Txt>
          <Txt v="caption">{current ? 'Tap to change the weekly amount' : 'Only at fair prices. You approve every buy.'}</Txt>
        </View>
        {add.isPending ? <ActivityIndicator color={colors.primaryDeep} /> : null}
      </View>
      <Pills
        value={current?.weeklyUsd ?? -1}
        onChange={(a) => add.mutate(a)}
        options={WEEKLY.map((a) => ({ value: a, label: `$${a}/wk` }))}
        label={(a) => `Add ${brand} at ${a} dollars a week`}
      />
      {add.isError ? <Txt style={{ color: colors.avoid }}>{(add.error as Error).message}</Txt> : null}
      {current ? (
        <Pressy onPress={() => router.navigate('/sip')} haptic={false} style={s.link}>
          <Txt v="title" style={{ color: colors.primaryDeep, fontSize: 14 }}>
            Open my Fair SIP
          </Txt>
          <Ionicons name="arrow-forward" size={15} color={colors.primaryDeep} />
        </Pressy>
      ) : null}
    </Card>
  )
}

const s = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  icon: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  link: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start' },
})
