// Portfolio: wallet identity and every stock bought through Fairshare (quantities read from the chain).
import { useQuery } from '@tanstack/react-query'
import { Href, router } from 'expo-router'
import React from 'react'
import { Alert, Linking, RefreshControl, ScrollView, Share, StyleSheet, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Attribution } from '@/components/attribution'
import { Logo, useMarket } from '@/components/market'
import { useSeekerWallet } from '@/components/seeker-wallet-provider'
import { Button, Card, ErrorNote, FadeIn, Ionicons, Loading, Pressy, Txt } from '@/components/ui'
import { colors, radius, TAB_SPACE } from '@/constants/theme'
import { api } from '@/lib/api'

const short = (a: string) => `${a.slice(0, 4)}…${a.slice(-4)}`

export default function PortfolioScreen() {
  const { account, connect, disconnect } = useSeekerWallet()
  const wallet = account?.address
  const market = useMarket()
  const history = useQuery({ queryKey: ['history', wallet], queryFn: () => api.history(wallet!), enabled: !!wallet })
  const logoFor = (rwaId: string) => market.data?.brands.find((b) => b.rwaId === rwaId)

  const invested = history.data?.holdings.reduce((s, h) => s + h.usdIn, 0) ?? 0

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top']}>
      <ScrollView
        contentContainerStyle={s.content}
        refreshControl={<RefreshControl tintColor={colors.lime} refreshing={history.isRefetching} onRefresh={() => void history.refetch()} />}
      >
        <FadeIn>
          <Txt v="h1">Portfolio</Txt>
        </FadeIn>

        <FadeIn delay={60}>
          <View style={s.wallet}>
            <View style={s.walletHead}>
              <View style={s.walletIcon}>
                <Ionicons name="wallet" size={20} color={colors.ink} />
              </View>
              <View style={{ flex: 1 }}>
                <Txt v="label" style={{ color: '#9B968A' }}>
                  {account ? 'CONNECTED WALLET' : 'NO WALLET'}
                </Txt>
                <Txt v="h2" style={{ color: '#fff' }}>
                  {account ? short(account.address) : 'Connect to start'}
                </Txt>
              </View>
              {account ? (
                <Pressy
                  onPress={() => void Share.share({ message: account.address }).catch(() => {})}
                  style={s.copy}
                  accessibilityLabel="Share or copy wallet address"
                >
                  <Ionicons name="copy-outline" size={16} color="#fff" />
                </Pressy>
              ) : null}
            </View>
            {account ? (
              <View style={s.walletStats}>
                <View>
                  <Txt v="label" style={{ color: '#9B968A' }}>
                    INVESTED
                  </Txt>
                  <Txt v="display" style={{ color: '#fff', fontSize: 30 }}>
                    ${invested.toFixed(2)}
                  </Txt>
                </View>
                <Pressy
                  onPress={() =>
                    Alert.alert('Disconnect wallet?', 'You can reconnect any time.', [
                      { text: 'Cancel', style: 'cancel' },
                      { text: 'Disconnect', style: 'destructive', onPress: () => void disconnect() },
                    ])
                  }
                  style={s.disconnect}
                >
                  <Txt v="caption" style={{ color: '#fff' }}>
                    Disconnect
                  </Txt>
                </Pressy>
              </View>
            ) : (
              <Button title="Connect wallet" icon="wallet-outline" onPress={() => void connect().catch(() => {})} style={{ backgroundColor: colors.lime }} />
            )}
          </View>
        </FadeIn>

        {!account ? null : history.isLoading ? (
          <Loading blocks={2} />
        ) : history.isError ? (
          <ErrorNote message={(history.error as Error).message} />
        ) : history.data && history.data.holdings.length > 0 ? (
          <>
            <Txt v="h2" style={{ marginTop: 6 }}>
              Holdings
            </Txt>
            {history.data.holdings.map((h, i) => {
              const mb = logoFor(h.rwaId)
              return (
                <Card key={h.mint} index={i} style={s.row} onPress={() => router.push({ pathname: '/verdict/[rwaId]', params: { rwaId: h.rwaId } })}>
                  <Logo uri={mb?.logo} name={mb?.brand ?? h.symbol} size={42} />
                  <View style={{ flex: 1 }}>
                    <Txt v="title">{mb?.brand ?? h.symbol}</Txt>
                    <Txt v="caption">
                      {h.symbol} · {h.issuer} · {h.buys} buy{h.buys === 1 ? '' : 's'}
                    </Txt>
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    <Txt v="number">${h.usdIn.toFixed(2)}</Txt>
                    {h.qty ? <Txt v="caption">{h.qty.toPrecision(4)} sh</Txt> : null}
                  </View>
                </Card>
              )
            })}
            <Txt v="h2" style={{ marginTop: 6 }}>
              Recent buys
            </Txt>
            {history.data.recent.map((r) => (
              <Pressy key={r.txSig} onPress={() => void Linking.openURL(`https://solscan.io/tx/${r.txSig}`)} style={s.tx} haptic={false}>
                <Ionicons
                  name={r.status === 'confirmed' ? 'checkmark-circle' : r.status === 'failed' ? 'close-circle' : 'time-outline'}
                  size={18}
                  color={r.status === 'confirmed' ? colors.up : r.status === 'failed' ? colors.down : colors.muted}
                />
                <Txt style={{ flex: 1 }}>
                  ${r.usdIn.toFixed(2)} → {r.symbol}
                </Txt>
                <Txt v="caption">{new Date(r.at).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}</Txt>
                <Ionicons name="open-outline" size={14} color={colors.faint} />
              </Pressy>
            ))}
          </>
        ) : (
          <Card index={1} style={{ alignItems: 'center', paddingVertical: 26, gap: 8 }}>
            <Ionicons name="briefcase-outline" size={30} color={colors.faint} />
            <Txt v="h2">No stocks yet</Txt>
            <Txt v="muted" style={{ textAlign: 'center' }}>
              Snap something you use, or start a weekly Fair SIP. Your buys show up here.
            </Txt>
            <Button title="Browse markets" kind="secondary" icon="pulse" onPress={() => router.navigate('/' as Href)} style={{ alignSelf: 'stretch', marginTop: 6 }} />
          </Card>
        )}

        <Attribution />
        <Txt v="caption" style={{ textAlign: 'center' }}>
          Prices update every 5 minutes. Not investment advice.
        </Txt>
      </ScrollView>
    </SafeAreaView>
  )
}

const s = StyleSheet.create({
  content: { padding: 16, gap: 12, paddingBottom: TAB_SPACE },
  wallet: { backgroundColor: colors.raised, borderWidth: 1, borderColor: '#2A2F17', borderRadius: radius.xl, padding: 18, gap: 18 },
  walletHead: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  walletIcon: { width: 42, height: 42, borderRadius: 21, backgroundColor: colors.lime, alignItems: 'center', justifyContent: 'center' },
  copy: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.tile, alignItems: 'center', justifyContent: 'center' },
  walletStats: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' },
  disconnect: { borderWidth: 1, borderColor: '#3A3A3C', borderRadius: radius.pill, paddingHorizontal: 12, paddingVertical: 7 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  tx: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.card, borderRadius: radius.md, padding: 14, borderWidth: 1, borderColor: colors.border },
})
