// "Add to weekly Fair SIP" on the verdict screen: pick a weekly amount; shows the current amount if already added.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { router } from 'expo-router'
import React from 'react'
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native'
import { useSeekerWallet } from '@/components/seeker-wallet-provider'
import { colors } from '@/constants/theme'
import { api } from '@/lib/api'

const WEEKLY = [5, 10, 20, 50]

export function AddToSip({ rwaId, brand }: { rwaId: string; brand: string }) {
  const { account } = useSeekerWallet()
  const qc = useQueryClient()
  const wallet = account?.address
  const basket = useQuery({ queryKey: ['basket', wallet], queryFn: () => api.basket(wallet!), enabled: !!wallet, staleTime: 30_000 })
  const current = basket.data?.items.find((i) => i.rwaId === rwaId)
  const add = useMutation({
    mutationFn: (weeklyUsd: number) => api.addToSip(wallet!, rwaId, weeklyUsd),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['basket'] }),
  })

  if (!wallet) return null // the Buy panel above already offers "Connect wallet"

  return (
    <View style={s.box}>
      <Text style={s.h}>{current ? `In your Fair SIP: $${current.weeklyUsd}/week` : `Buy ${brand} every week`}</Text>
      <Text style={s.small}>
        {current ? 'Change the weekly amount:' : 'Fairshare checks the price each week and asks you to approve only fair buys.'}
      </Text>
      <View style={s.row}>
        {WEEKLY.map((a) => (
          <Pressable
            key={a}
            disabled={add.isPending}
            onPress={() => add.mutate(a)}
            style={[s.chip, current?.weeklyUsd === a && s.chipOn]}
            accessibilityLabel={`Add ${brand} at ${a} dollars a week`}
          >
            <Text style={[s.chipText, current?.weeklyUsd === a && { color: '#fff' }]}>${a}/wk</Text>
          </Pressable>
        ))}
        {add.isPending ? <ActivityIndicator /> : null}
      </View>
      {add.isError ? <Text style={[s.small, { color: colors.avoid }]}>{(add.error as Error).message}</Text> : null}
      {add.isSuccess || current ? (
        <Text style={s.link} onPress={() => router.push('/sip')}>
          Open my Fair SIP ›
        </Text>
      ) : null}
    </View>
  )
}

const s = StyleSheet.create({
  box: { backgroundColor: colors.card, borderRadius: 14, padding: 14, gap: 8, borderWidth: 1, borderColor: colors.border },
  h: { fontSize: 16, fontWeight: '700', color: colors.text },
  small: { color: colors.muted, fontSize: 12 },
  row: { flexDirection: 'row', gap: 8, alignItems: 'center', flexWrap: 'wrap' },
  chip: { borderWidth: 1, borderColor: colors.border, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8 },
  chipOn: { backgroundColor: colors.fair, borderColor: colors.fair },
  chipText: { color: colors.text, fontWeight: '600' },
  link: { color: colors.primary, fontWeight: '600' },
})
