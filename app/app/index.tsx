import { useQuery } from '@tanstack/react-query'
import { router } from 'expo-router'
import React, { useEffect, useState } from 'react'
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { AccountFeatureIndex } from '@/features/account/account-feature-index'
import { api } from '@/lib/api'
import { colors } from '@/constants/theme'

const SUGGESTIONS = ['Coke', 'iPhone', 'Nike', "McDonald's", 'Starbucks', 'Instagram']

function useDebounced<T>(value: T, ms: number) {
  const [v, setV] = useState(value)
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms)
    return () => clearTimeout(t)
  }, [value, ms])
  return v
}

export default function HomeScreen() {
  const [q, setQ] = useState('')
  const dq = useDebounced(q.trim(), 250)
  const search = useQuery({ queryKey: ['search', dq], queryFn: () => api.searchBrands(dq), enabled: dq.length > 0 })

  return (
    <SafeAreaView style={s.screen}>
      <Text style={s.title}>Fairshare</Text>
      <Text style={s.subtitle}>Own the brands you use, never at the markup.</Text>

      <Pressable style={s.snap} onPress={() => router.push('/snap')} accessibilityLabel="Snap a product">
        <Text style={s.snapIcon}>◎</Text>
        <View style={{ flex: 1 }}>
          <Text style={s.snapTitle}>Snap what you use</Text>
          <Text style={s.snapSub}>Point at a product, logo or receipt</Text>
        </View>
      </Pressable>

      <Pressable style={s.sip} onPress={() => router.push('/sip')} accessibilityLabel="Open my weekly Fair SIP">
        <Text style={s.sipTitle}>My weekly Fair SIP</Text>
        <Text style={s.chev}>›</Text>
      </Pressable>
      <Pressable style={s.sip} onPress={() => router.push('/proof')} accessibilityLabel="Why the token you pick matters">
        <Text style={s.sipTitle}>Why the token matters</Text>
        <Text style={s.chev}>›</Text>
      </Pressable>

      <TextInput
        value={q}
        onChangeText={setQ}
        placeholder="Search a brand or product (e.g. Sprite, iPhone)"
        placeholderTextColor={colors.muted}
        style={s.input}
        autoCorrect={false}
        returnKeyType="search"
      />

      {dq.length === 0 ? (
        <View style={s.chips}>
          {SUGGESTIONS.map((t) => (
            <Pressable key={t} onPress={() => setQ(t)} style={s.chip}>
              <Text style={s.chipText}>{t}</Text>
            </Pressable>
          ))}
        </View>
      ) : search.isLoading ? (
        <ActivityIndicator style={{ marginTop: 16 }} />
      ) : search.isError ? (
        <Text style={s.error}>Couldn&apos;t reach the server. {(search.error as Error).message}</Text>
      ) : (
        <FlatList
          data={search.data ?? []}
          keyExtractor={(b) => b.rwaId}
          ListEmptyComponent={<Text style={s.muted}>No tokenized stock found for “{dq}”.</Text>}
          renderItem={({ item }) => (
            <Pressable style={s.row} onPress={() => router.push({ pathname: '/verdict/[rwaId]', params: { rwaId: item.rwaId } })}>
              <View style={{ flex: 1 }}>
                <Text style={s.rowTitle}>{item.brand}</Text>
                <Text style={s.muted}>
                  {item.ticker} · {item.tokens} token{item.tokens === 1 ? '' : 's'} on Solana
                </Text>
              </View>
              <Text style={s.chev}>›</Text>
            </Pressable>
          )}
          style={{ flexGrow: 0 }}
        />
      )}

      <View style={{ flex: 1 }} />
      <View style={s.wallet}>
        <AccountFeatureIndex />
      </View>
    </SafeAreaView>
  )
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg, paddingHorizontal: 16, gap: 12 },
  title: { fontSize: 28, fontWeight: '800', color: colors.text, marginTop: 12 },
  subtitle: { color: colors.muted, marginTop: -6 },
  snap: { flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: colors.primary, borderRadius: 16, padding: 18 },
  snapIcon: { color: '#fff', fontSize: 34 },
  snapTitle: { color: '#fff', fontSize: 18, fontWeight: '800' },
  snapSub: { color: 'rgba(255,255,255,0.85)' },
  sip: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.card, borderColor: colors.border, borderWidth: 1, borderRadius: 14, paddingHorizontal: 16, paddingVertical: 12 },
  sipTitle: { flex: 1, fontSize: 16, fontWeight: '700', color: colors.text },
  input: { backgroundColor: colors.card, borderColor: colors.border, borderWidth: 1, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, fontSize: 16, color: colors.text },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { backgroundColor: colors.card, borderColor: colors.border, borderWidth: 1, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 },
  chipText: { color: colors.text },
  row: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.card, borderRadius: 12, padding: 14, marginBottom: 8, borderColor: colors.border, borderWidth: 1 },
  rowTitle: { fontSize: 17, fontWeight: '600', color: colors.text },
  chev: { fontSize: 24, color: colors.muted },
  muted: { color: colors.muted },
  error: { color: colors.avoid },
  wallet: { paddingBottom: 12 },
})
