// One holding: what you own, what it's worth now, profit/loss on what you bought here, and selling.
// Selling mirrors buying: live quote → review → wallet signs → confirmed on chain.
import { useQuery, useQueryClient } from '@tanstack/react-query'
import * as Haptics from 'expo-haptics'
import { router, Stack, useLocalSearchParams } from 'expo-router'
import React, { useState } from 'react'
import { ActivityIndicator, Linking, ScrollView, StyleSheet, View } from 'react-native'
import { Attribution } from '@/components/attribution'
import { Change, Logo } from '@/components/market'
import { useSeekerWallet } from '@/components/seeker-wallet-provider'
import { useSession } from '@/components/session-provider'
import { SignInCard } from '@/components/sign-in-card'
import { Button, Card, ErrorNote, FadeIn, Ionicons, Loading, Pills, Pressy, Txt } from '@/components/ui'
import { colors, radius } from '@/constants/theme'
import { api, Holding, PreparedSell } from '@/lib/api'
import { money as usd } from '@/lib/format'
import { fmtTokens, QUOTE_MAX_AGE_MS, signSwap, waitForConfirm } from '@/lib/trade'

export default function HoldingScreen() {
  const { mint } = useLocalSearchParams<{ mint: string }>()
  const { account } = useSeekerWallet()
  const { signedIn } = useSession()
  const wallet = account?.address
  const p = useQuery({ queryKey: ['portfolio', wallet], queryFn: () => api.portfolio(wallet!), enabled: signedIn })
  const h = p.data?.holdings.find((x) => x.mint === mint)
  const activity = p.data?.activity.filter((a) => h && a.symbol === h.symbol) ?? []

  return (
    <>
      <Stack.Screen options={{ title: h?.brand ?? 'Holding' }} />
      <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={s.content}>
        {!wallet || !signedIn ? (
          <SignInCard body="Sign in to see this holding and sell it." />
        ) : p.isLoading ? (
          <Loading blocks={3} />
        ) : p.isError ? (
          <ErrorNote message={(p.error as Error).message} />
        ) : !h ? (
          <Card style={{ alignItems: 'center', gap: 8, paddingVertical: 24 }}>
            <Ionicons name="checkmark-done" size={28} color={colors.fair} />
            <Txt v="h2">Nothing left here</Txt>
            <Txt v="muted" style={{ textAlign: 'center' }}>You don't hold this token any more.</Txt>
            <Button title="Back to Portfolio" kind="secondary" onPress={() => router.back()} style={{ alignSelf: 'stretch' }} />
          </Card>
        ) : (
          <>
            <FadeIn style={s.head}>
              <Logo uri={h.logo} name={h.brand} size={52} />
              <View style={{ flex: 1 }}>
                <Txt v="h1">{h.brand}</Txt>
                <Txt v="caption">
                  {h.symbol} · {h.issuer}
                </Txt>
              </View>
            </FadeIn>

            <Card index={0} style={{ gap: 14 }}>
              <View>
                <Txt v="label">YOUR POSITION</Txt>
                <Txt v="display">{h.value != null ? usd(h.value) : '—'}</Txt>
                <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
                  {h.change24hPct != null ? <Change pct={h.change24hPct} /> : null}
                  <Txt v="caption">today</Txt>
                </View>
              </View>
              <View style={s.grid}>
                <Stat k="Shares" v={fmtTokens(h.qty)} />
                <Stat k="Price" v={h.price != null ? usd(h.price) : '—'} />
                <Stat k="Cost" v={h.cost != null ? usd(h.cost) : '—'} />
                <Stat
                  k="Profit / loss"
                  v={h.pnl != null ? `${h.pnl >= 0 ? '+' : '−'}${usd(Math.abs(h.pnl))}${h.pnlPct != null ? ` (${h.pnlPct >= 0 ? '+' : ''}${h.pnlPct.toFixed(1)}%)` : ''}` : '—'}
                  tone={h.pnl == null ? undefined : h.pnl >= 0 ? colors.up : colors.down}
                />
              </View>
              {h.costCoverage !== 'full' ? (
                <Txt v="caption">
                  {h.costCoverage === 'none'
                    ? 'These shares were not bought through Fairshare, so we can’t show their cost or profit.'
                    : 'Some of these shares came from outside Fairshare. Cost and profit cover only the part bought here.'}
                </Txt>
              ) : null}
            </Card>

            <SellPanel h={h} wallet={wallet} />

            <Button
              title={`Buy more ${h.brand}`}
              kind="secondary"
              icon="add"
              onPress={() => router.push({ pathname: '/verdict/[rwaId]', params: { rwaId: h.rwaId } })}
            />

            {activity.length ? (
              <View style={{ gap: 8 }}>
                <Txt v="h2">Your trades</Txt>
                {activity.map((a) => (
                  <Pressy key={a.txSig} onPress={() => void Linking.openURL(`https://solscan.io/tx/${a.txSig}`)} style={s.tx} haptic={false}>
                    <Ionicons name={a.side === 'sell' ? 'arrow-up-circle' : 'arrow-down-circle'} size={18} color={a.side === 'sell' ? colors.caution : colors.up} />
                    <Txt style={{ flex: 1 }}>
                      {a.side === 'sell' ? 'Sold' : 'Bought'} {a.qty ? fmtTokens(a.qty) : ''} for {usd(a.usd)}
                      {a.status !== 'confirmed' ? ` · ${a.status}` : ''}
                    </Txt>
                    <Txt v="caption">{new Date(a.at).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}</Txt>
                  </Pressy>
                ))}
              </View>
            ) : null}
            <Attribution />
          </>
        )}
      </ScrollView>
    </>
  )
}

const Stat = ({ k, v, tone }: { k: string; v: string; tone?: string }) => (
  <View style={s.stat}>
    <Txt v="caption">{k}</Txt>
    <Txt v="number" style={tone ? { color: tone } : undefined}>
      {v}
    </Txt>
  </View>
)

type Step =
  | { kind: 'idle' }
  | { kind: 'preparing' }
  | { kind: 'review'; sell: PreparedSell; at: number }
  | { kind: 'signing'; sell: PreparedSell }
  | { kind: 'confirming'; sell: PreparedSell; sig: string }
  | { kind: 'done'; sell: PreparedSell; sig: string; usd: number }
  | { kind: 'error'; message: string; sig?: string }

const SHARES = [
  { label: '25%', value: 0.25 },
  { label: '50%', value: 0.5 },
  { label: '75%', value: 0.75 },
  { label: 'All', value: 1 },
] as const

function SellPanel({ h, wallet }: { h: Holding; wallet: string }) {
  const { signAndSendSerialized } = useSeekerWallet()
  const qc = useQueryClient()
  const [fraction, setFraction] = useState<number>(1)
  const [step, setStep] = useState<Step>({ kind: 'idle' })
  const estimate = h.value != null ? h.value * fraction : null

  async function prepare() {
    setStep({ kind: 'preparing' })
    try {
      const sell = await api.prepareSell(wallet, h.mint, fraction)
      setStep({ kind: 'review', sell, at: Date.now() })
    } catch (e) {
      setStep({ kind: 'error', message: (e as Error).message })
    }
  }

  async function sign(sell: PreparedSell, at: number) {
    if (Date.now() - at > QUOTE_MAX_AGE_MS) return void prepare() // price moved on; show fresh numbers first
    setStep({ kind: 'signing', sell })
    const signed = await signSwap(signAndSendSerialized, sell.swapTransaction)
    if (signed.kind === 'cancelled') return setStep({ kind: 'review', sell, at: 0 })
    if (signed.kind === 'error') return setStep({ kind: 'error', message: signed.message })
    setStep({ kind: 'confirming', sell, sig: signed.sig })
    const st = await waitForConfirm({ signature: signed.sig, wallet, mint: h.mint, amountUsd: sell.amountUsd, side: 'sell' })
    if (st?.status === 'CONFIRMED') {
      for (const key of ['portfolio', 'history', 'basket']) void qc.invalidateQueries({ queryKey: [key] })
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {})
      return setStep({ kind: 'done', sell, sig: signed.sig, usd: st.usd ?? sell.amountUsd })
    }
    if (st?.status === 'FAILED') return setStep({ kind: 'error', sig: signed.sig, message: 'The sale failed on-chain (price may have moved past 0.5%). Your shares were not sold.' })
    setStep({ kind: 'error', sig: signed.sig, message: 'Still not confirmed after a minute. Check the transaction below before trying again.' })
  }

  const solscan = (sig: string) => (
    <Pressy onPress={() => void Linking.openURL(`https://solscan.io/tx/${sig}`)} haptic={false} style={s.link}>
      <Ionicons name="open-outline" size={15} color={colors.primaryDeep} />
      <Txt v="title" style={{ color: colors.primaryDeep, fontSize: 14 }}>
        View transaction on Solscan
      </Txt>
    </Pressy>
  )

  return (
    <Card index={1} style={{ gap: 12 }}>
      {step.kind === 'idle' ? (
        <>
          <Txt v="h2">Sell</Txt>
          <Pills options={SHARES.map((x) => ({ label: x.label, value: x.value }))} value={fraction} onChange={(v) => setFraction(Number(v))} />
          <Txt v="muted">
            {fmtTokens(h.qty * fraction)} {h.symbol}
            {estimate != null ? `, about ${usd(estimate)}` : ''}. Paid out in USDC.
          </Txt>
          <Button title="Get a sell quote" icon="swap-vertical" onPress={() => void prepare()} />
        </>
      ) : step.kind === 'preparing' ? (
        <Busy text="Getting a live quote…" />
      ) : step.kind === 'review' ? (
        <FadeIn style={{ gap: 10 }}>
          <Txt v="h2">Review your sale</Txt>
          <View style={s.receipt}>
            <Line k="You sell" val={`${fmtTokens(step.sell.qtyUi)} ${step.sell.symbol}`} strong />
            <Line k="You get about" val={`${usd(step.sell.amountUsd)} USDC`} strong />
            {step.sell.pricePerToken ? <Line k="Price per share" val={usd(step.sell.pricePerToken)} /> : null}
            <Line k="Price impact" val={`${step.sell.priceImpactPct.toFixed(2)}%`} />
            <Line k="Max slippage" val={`${(step.sell.slippageBps / 100).toFixed(1)}%`} />
            {step.sell.route.length ? <Line k="Route" val={step.sell.route.join(' → ')} /> : null}
          </View>
          {step.sell.priceImpactPct > 1 ? (
            <Txt style={{ color: colors.caution }}>⚠ This sale moves the price by {step.sell.priceImpactPct.toFixed(1)}%. Selling a smaller share, or during US market hours, usually costs less.</Txt>
          ) : null}
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Button title="Cancel" kind="secondary" onPress={() => setStep({ kind: 'idle' })} style={{ flex: 1 }} />
            <Button title="Confirm in wallet" icon="shield-checkmark" onPress={() => void sign(step.sell, step.at)} style={{ flex: 1.6 }} />
          </View>
        </FadeIn>
      ) : step.kind === 'signing' ? (
        <Busy text="Approve the sale in your wallet…" />
      ) : step.kind === 'confirming' ? (
        <>
          <Busy text="Sent. Waiting for Solana to confirm…" />
          {solscan(step.sig)}
        </>
      ) : step.kind === 'done' ? (
        <FadeIn style={{ gap: 8, alignItems: 'center' }}>
          <View style={s.doneIcon}>
            <Ionicons name="checkmark" size={30} color={colors.fair} />
          </View>
          <Txt v="h2" style={{ textAlign: 'center' }}>
            Sold for {usd(step.usd)}
          </Txt>
          <Txt v="muted" style={{ textAlign: 'center' }}>
            {fmtTokens(step.sell.qtyUi)} {step.sell.symbol}. The USDC is in your wallet.
          </Txt>
          {solscan(step.sig)}
          <Button title="Done" kind="secondary" onPress={() => setStep({ kind: 'idle' })} style={{ alignSelf: 'stretch' }} />
        </FadeIn>
      ) : (
        <FadeIn style={{ gap: 10 }}>
          <View style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start' }}>
            <Ionicons name="alert-circle" size={20} color={colors.avoid} />
            <Txt style={{ color: colors.avoid, flex: 1 }}>{step.message}</Txt>
          </View>
          {step.sig ? solscan(step.sig) : null}
          <Button title="Try again" kind="secondary" icon="refresh" onPress={() => setStep({ kind: 'idle' })} />
        </FadeIn>
      )}
    </Card>
  )
}

const Busy = ({ text }: { text: string }) => (
  <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center', paddingVertical: 10, justifyContent: 'center' }}>
    <ActivityIndicator color={colors.primaryDeep} />
    <Txt v="muted">{text}</Txt>
  </View>
)
const Line = ({ k, val, strong }: { k: string; val: string; strong?: boolean }) => (
  <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}>
    <Txt v="muted">{k}</Txt>
    <Txt v={strong ? 'title' : 'body'} style={{ flexShrink: 1, textAlign: 'right' }}>
      {val}
    </Txt>
  </View>
)

const s = StyleSheet.create({
  content: { padding: 16, gap: 12, paddingBottom: 40 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 12 },
  stat: { width: '50%', gap: 2 },
  receipt: { backgroundColor: colors.bg, borderRadius: radius.md, padding: 14, gap: 8 },
  link: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'center', paddingVertical: 4 },
  doneIcon: { width: 60, height: 60, borderRadius: 30, backgroundColor: colors.fairBg, alignItems: 'center', justifyContent: 'center' },
  tx: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.card, borderRadius: radius.md, padding: 14, borderWidth: 1, borderColor: colors.border },
})
