// Portfolio: live value of every tokenized stock the wallet holds (read from chain, priced by Coingecko),
// profit/loss on trades made through Fairshare, cash available, and recent buys and sells.
import { useQuery } from '@tanstack/react-query'
import { Href, router } from 'expo-router'
import React from 'react'
import { Alert, Linking, RefreshControl, ScrollView, Share, StyleSheet, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Attribution } from '@/components/attribution'
import { Change, Logo } from '@/components/market'
import { useSeekerWallet } from '@/components/seeker-wallet-provider'
import { useSession } from '@/components/session-provider'
import { SignInCard } from '@/components/sign-in-card'
import { Button, Card, ErrorNote, FadeIn, Ionicons, Loading, Pressy, Txt } from '@/components/ui'
import { colors, radius, TAB_SPACE } from '@/constants/theme'
import { api } from '@/lib/api'
import { money } from '@/lib/format'
import { fmtTokens } from '@/lib/trade'

const short = (a: string) => `${a.slice(0, 4)}…${a.slice(-4)}`
const signed = (x: number) => `${x >= 0 ? '+' : '−'}${money(Math.abs(x))}`

export default function PortfolioScreen() {
  const { account } = useSeekerWallet()
  const { signedIn, signOut } = useSession()
  const wallet = account?.address
  const p = useQuery({ queryKey: ['portfolio', wallet], queryFn: () => api.portfolio(wallet!), enabled: signedIn, refetchInterval: 60_000 })
  const t = p.data?.totals

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top']}>
      <ScrollView
        contentContainerStyle={s.content}
        refreshControl={<RefreshControl tintColor={colors.lime} refreshing={p.isRefetching} onRefresh={() => void p.refetch()} />}
      >
        <FadeIn style={s.titleRow}>
          <Txt v="h1">Portfolio</Txt>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {account ? (
              <Pressy onPress={() => void Share.share({ message: account.address }).catch(() => {})} style={s.addr} accessibilityLabel="Share or copy wallet address">
                <Ionicons name="wallet-outline" size={14} color={colors.muted} />
                <Txt v="caption">{short(account.address)}</Txt>
              </Pressy>
            ) : null}
            <Pressy onPress={() => router.push('/settings')} style={s.gear} accessibilityLabel="Settings">
              <Ionicons name="settings-outline" size={18} color={colors.text} />
            </Pressy>
          </View>
        </FadeIn>

        {!account || !signedIn ? (
          <FadeIn delay={60}>
            <SignInCard body="See every tokenized stock you own, what it's worth right now, and your profit or loss." />
          </FadeIn>
        ) : p.isLoading ? (
          <Loading blocks={3} />
        ) : p.isError ? (
          <ErrorNote message={(p.error as Error).message} />
        ) : p.data && t ? (
          <>
            <FadeIn delay={60}>
              <View style={s.hero}>
                <Txt v="label">TOTAL VALUE</Txt>
                <Txt v="display" style={{ fontSize: 40, lineHeight: 44 }}>
                  {money(t.value)}
                </Txt>
                <View style={s.heroStats}>
                  <HeroStat k="Today" v={signed(t.change24hUsd)} tone={t.change24hUsd >= 0 ? colors.up : colors.down} />
                  <HeroStat
                    k="Profit / loss"
                    v={t.cost > 0 ? `${signed(t.pnl)}${t.pnlPct != null ? ` (${t.pnlPct >= 0 ? '+' : ''}${t.pnlPct.toFixed(1)}%)` : ''}` : '—'}
                    tone={t.cost > 0 ? (t.pnl >= 0 ? colors.up : colors.down) : undefined}
                  />
                </View>
                {Math.abs(t.realized) >= 0.005 ? <Txt v="caption">Realised from sales: {signed(t.realized)}</Txt> : null}
              </View>
            </FadeIn>

            <Card index={1} style={s.cash}>
              <Cash k="USDC to invest" v={money(p.data.cash.usdc)} icon="cash-outline" />
              <View style={s.divider} />
              <Cash k="SOL for fees" v={p.data.cash.sol.toFixed(4)} icon="flash-outline" warn={p.data.cash.sol < 0.003} />
            </Card>
            {p.data.cash.sol < 0.003 ? (
              <Txt v="caption" style={{ color: colors.caution }}>
                Keep about 0.01 SOL in this wallet to pay network fees for buying and selling.
              </Txt>
            ) : null}

            {p.data.holdings.length ? (
              <>
                <Txt v="h2" style={{ marginTop: 6 }}>
                  Holdings
                </Txt>
                {p.data.holdings.map((h, i) => (
                  <Card key={h.mint} index={i + 2} style={s.row} onPress={() => router.push({ pathname: '/holding/[mint]', params: { mint: h.mint } })}>
                    <Logo uri={h.logo} name={h.brand} size={42} />
                    <View style={{ flex: 1 }}>
                      <Txt v="title">{h.brand}</Txt>
                      <Txt v="caption">
                        {fmtTokens(h.qty)} {h.symbol}
                      </Txt>
                    </View>
                    <View style={{ alignItems: 'flex-end', gap: 4 }}>
                      <Txt v="number">{h.value != null ? money(h.value) : '—'}</Txt>
                      {h.pnlPct != null ? (
                        <Txt v="caption" style={{ color: h.pnlPct >= 0 ? colors.up : colors.down }}>
                          {h.pnlPct >= 0 ? '+' : ''}
                          {h.pnlPct.toFixed(1)}%
                        </Txt>
                      ) : (
                        <Change pct={h.change24hPct} />
                      )}
                    </View>
                  </Card>
                ))}
              </>
            ) : (
              <Card index={2} style={{ alignItems: 'center', paddingVertical: 26, gap: 8 }}>
                <Ionicons name="briefcase-outline" size={30} color={colors.faint} />
                <Txt v="h2">No stocks yet</Txt>
                <Txt v="muted" style={{ textAlign: 'center' }}>
                  Snap something you use, or start a weekly Fair SIP. What you own shows up here.
                </Txt>
                <Button title="Browse markets" kind="secondary" icon="pulse" onPress={() => router.navigate('/' as Href)} style={{ alignSelf: 'stretch', marginTop: 6 }} />
              </Card>
            )}

            {p.data.activity.length ? (
              <>
                <Txt v="h2" style={{ marginTop: 6 }}>
                  Activity
                </Txt>
                {p.data.activity.map((a) => (
                  <Pressy key={a.txSig} onPress={() => void Linking.openURL(`https://solscan.io/tx/${a.txSig}`)} style={s.tx} haptic={false}>
                    <Ionicons
                      name={a.status === 'failed' ? 'close-circle' : a.status === 'pending' ? 'time-outline' : a.side === 'sell' ? 'arrow-up-circle' : 'arrow-down-circle'}
                      size={18}
                      color={a.status === 'failed' ? colors.down : a.status === 'pending' ? colors.muted : a.side === 'sell' ? colors.caution : colors.up}
                    />
                    <Txt style={{ flex: 1 }}>
                      {a.side === 'sell' ? 'Sold' : 'Bought'} {a.symbol} · {money(a.usd)}
                    </Txt>
                    <Txt v="caption">{new Date(a.at).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}</Txt>
                    <Ionicons name="open-outline" size={14} color={colors.faint} />
                  </Pressy>
                ))}
              </>
            ) : null}

            <Pressy
              onPress={() =>
                Alert.alert('Disconnect wallet?', 'You can reconnect any time.', [
                  { text: 'Cancel', style: 'cancel' },
                  { text: 'Disconnect', style: 'destructive', onPress: () => void signOut() },
                ])
              }
              style={s.disconnect}
            >
              <Ionicons name="log-out-outline" size={16} color={colors.muted} />
              <Txt v="caption">Disconnect wallet</Txt>
            </Pressy>
          </>
        ) : null}

        <Attribution />
        <Txt v="caption" style={{ textAlign: 'center' }}>
          Holdings read from Solana. Prices refresh every minute. Not investment advice.
        </Txt>
      </ScrollView>
    </SafeAreaView>
  )
}

const HeroStat = ({ k, v, tone }: { k: string; v: string; tone?: string }) => (
  <View style={{ gap: 2 }}>
    <Txt v="caption">{k}</Txt>
    <Txt v="number" style={tone ? { color: tone } : undefined}>
      {v}
    </Txt>
  </View>
)
const Cash = ({ k, v, icon, warn }: { k: string; v: string; icon: 'cash-outline' | 'flash-outline'; warn?: boolean }) => (
  <View style={{ flex: 1, gap: 4 }}>
    <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
      <Ionicons name={icon} size={14} color={warn ? colors.caution : colors.muted} />
      <Txt v="caption">{k}</Txt>
    </View>
    <Txt v="number" style={warn ? { color: colors.caution } : undefined}>
      {v}
    </Txt>
  </View>
)

const s = StyleSheet.create({
  content: { padding: 16, gap: 12, paddingBottom: TAB_SPACE },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  gear: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.tile, alignItems: 'center', justifyContent: 'center' },
  addr: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.tile, borderRadius: radius.pill, paddingHorizontal: 12, paddingVertical: 7 },
  hero: { backgroundColor: colors.raised, borderWidth: 1, borderColor: '#2A2F17', borderRadius: radius.xl, padding: 20, gap: 10 },
  heroIcon: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.lime, alignItems: 'center', justifyContent: 'center' },
  heroStats: { flexDirection: 'row', gap: 28, marginTop: 4 },
  cash: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  divider: { width: StyleSheet.hairlineWidth, alignSelf: 'stretch', backgroundColor: colors.border },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  tx: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.card, borderRadius: radius.md, padding: 14, borderWidth: 1, borderColor: colors.border },
  disconnect: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'center', paddingVertical: 10, marginTop: 6 },
})
