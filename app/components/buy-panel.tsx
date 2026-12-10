// Buy flow on the verdict screen: prepare (server builds an unsigned Jupiter swap) → review → the wallet signs
// and sends via Mobile Wallet Adapter → poll the server until the transaction is confirmed.
import { getBase64Encoder } from '@solana/kit'
import { useQueryClient } from '@tanstack/react-query'
import React, { useState } from 'react'
import * as Haptics from 'expo-haptics'
import { ActivityIndicator, Linking, StyleSheet, View } from 'react-native'
import { Button, Card, FadeIn, Ionicons, Pressy, Txt } from '@/components/ui'
import { useSeekerWallet } from '@/components/seeker-wallet-provider'
import { colors, radius } from '@/constants/theme'
import { api, PreparedBuy, Verdict } from '@/lib/api'

type Step =
  | { kind: 'idle' }
  | { kind: 'preparing' }
  | { kind: 'review'; buy: PreparedBuy; at: number }
  | { kind: 'signing'; buy: PreparedBuy }
  | { kind: 'confirming'; buy: PreparedBuy; sig: string }
  | { kind: 'done'; buy: PreparedBuy; sig: string }
  | { kind: 'error'; message: string; sig?: string }

const QUOTE_MAX_AGE_MS = 30_000 // older quotes are rebuilt before signing
const fmtTokens = (x: number) => (x >= 1 ? x.toFixed(4) : x.toPrecision(4))

/** Seeker Connect error codes: `cancelled` is a normal outcome (null = say nothing). */
function walletMessage(e: unknown, afterSend = false): string | null {
  const code = (e as { code?: string })?.code
  const m = (e as Error)?.message ?? String(e)
  if (code === 'cancelled') return null
  // After signAndSend the swap may still have landed; never invite an immediate retry.
  if (code === 'session-closed' && afterSend)
    return 'The wallet closed before replying, so your buy may still have gone through. Check Portfolio or your wallet before trying again.'
  if (code === 'authorization-declined' || code === 'request-declined' || /declin|reject/i.test(m))
    return 'You declined in the wallet. Nothing was bought.'
  if (code === 'association-failed') return 'Couldn’t reach your wallet. Open it once, then try again.'
  if (/no wallet|not found|ActivityNotFound/i.test(m)) return 'No wallet app found. Install or open your wallet, then try again.'
  return m
}

export function BuyPanel({ v }: { v: Verdict }) {
  const { account, connect, signAndSendSerialized } = useSeekerWallet()
  const queryClient = useQueryClient()
  const [step, setStep] = useState<Step>({ kind: 'idle' })
  const best = v.tokens.find((t) => t.mint === v.verdict.recommendedMint)
  if (!best || v.verdict.level === 'AVOID') return null

  async function prepare() {
    if (!account) return
    setStep({ kind: 'preparing' })
    try {
      const buy = await api.prepareBuy(account.address, best!.mint, v.amountUsd)
      setStep({ kind: 'review', buy, at: Date.now() })
      return buy
    } catch (e) {
      setStep({ kind: 'error', message: (e as Error).message })
    }
  }

  async function sign(buy: PreparedBuy, at: number) {
    if (Date.now() - at > QUOTE_MAX_AGE_MS) {
      const fresh = await prepare() // price moved on; show the new numbers before signing
      if (fresh) setStep({ kind: 'review', buy: fresh, at: Date.now() })
      return
    }
    setStep({ kind: 'signing', buy })
    let sig: string
    try {
      sig = await signAndSendSerialized(new Uint8Array(getBase64Encoder().encode(buy.swapTransaction)))
    } catch (e) {
      const message = walletMessage(e, true)
      setStep(message ? { kind: 'error', message } : { kind: 'review', buy, at: 0 }) // at 0 → re-quote on next tap
      return
    }
    setStep({ kind: 'confirming', buy, sig })
    for (let i = 0; i < 30; i++) {
      await new Promise((r) => setTimeout(r, 2000))
      try {
        const st = await api.orderStatus({ signature: sig, wallet: account!.address, mint: best!.mint, amountUsd: buy.amountUsd })
        if (st.status === 'CONFIRMED') {
          void queryClient.invalidateQueries({ queryKey: ['basket'] })
          void queryClient.invalidateQueries({ queryKey: ['history'] })
          void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {})
          return setStep({ kind: 'done', buy: st.qty ? { ...buy, outAmountUi: st.qty } : buy, sig })
        }
        if (st.status === 'FAILED')
          return setStep({ kind: 'error', sig, message: 'The swap failed on-chain (price may have moved past 0.5%). Your USDC was not spent.' })
      } catch {}
    }
    setStep({ kind: 'error', sig, message: 'Still not confirmed after a minute. Check the transaction below before trying again.' })
  }

  const solscan = (sig: string) => (
    <Pressy onPress={() => void Linking.openURL(`https://solscan.io/tx/${sig}`)} haptic={false} style={s.linkRow}>
      <Ionicons name="open-outline" size={15} color={colors.primaryDeep} />
      <Txt v="title" style={{ color: colors.primaryDeep, fontSize: 14 }}>
        View transaction on Solscan
      </Txt>
    </Pressy>
  )

  return (
    <Card index={1}>
      {!account ? (
        <>
          <Txt v="h2">Buy {best.symbol}</Txt>
          <Txt v="muted">Connect a wallet to buy. You review every detail before anything is signed.</Txt>
          <Button
            title="Connect wallet"
            icon="wallet-outline"
            onPress={() => {
              setStep({ kind: 'idle' })
              connect().catch((e) => {
                console.warn('wallet connect failed', e)
                const message = walletMessage(e)
                if (message) setStep({ kind: 'error', message })
              })
            }}
          />
          {step.kind === 'error' ? <Txt style={{ color: colors.avoid }}>{step.message}</Txt> : null}
        </>
      ) : step.kind === 'idle' ? (
        <>
          <Button title={`Buy $${v.amountUsd} of ${best.symbol}`} icon="flash" onPress={() => void prepare()} />
          <Txt v="caption" style={{ textAlign: 'center' }}>
            Paid in USDC. You review the exact amount before your wallet signs.
          </Txt>
        </>
      ) : step.kind === 'preparing' ? (
        <Busy text="Getting a live quote…" />
      ) : step.kind === 'review' ? (
        <FadeIn style={{ gap: 10 }}>
          <Txt v="h2">Review your buy</Txt>
          <View style={s.receipt}>
            <Line k="You pay" val={`$${step.buy.amountUsd.toFixed(2)} USDC`} strong />
            <Line k="You get about" val={`${fmtTokens(step.buy.outAmountUi)} ${step.buy.symbol}`} strong />
            {step.buy.pricePerToken ? <Line k="Price per share" val={`$${step.buy.pricePerToken.toFixed(2)}`} /> : null}
            <Line k="Price impact" val={`${step.buy.priceImpactPct.toFixed(2)}%`} />
            <Line k="Max slippage" val={`${(step.buy.slippageBps / 100).toFixed(1)}%`} />
            <Line k="Issuer" val={step.buy.issuer} />
            {step.buy.route.length ? <Line k="Route" val={step.buy.route.join(' → ')} /> : null}
          </View>
          {v.verdict.level === 'CAUTION' ? <Txt style={{ color: colors.caution }}>⚠ {v.verdict.text}</Txt> : null}
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Button title="Cancel" kind="secondary" onPress={() => setStep({ kind: 'idle' })} style={{ flex: 1 }} />
            <Button title="Confirm in wallet" icon="shield-checkmark" onPress={() => void sign(step.buy, step.at)} style={{ flex: 1.6 }} />
          </View>
        </FadeIn>
      ) : step.kind === 'signing' ? (
        <Busy text="Approve the swap in your wallet…" />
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
            Bought about {fmtTokens(step.buy.outAmountUi)} {step.buy.symbol}
          </Txt>
          <Txt v="muted" style={{ textAlign: 'center' }}>
            ${step.buy.amountUsd.toFixed(2)} at {step.buy.priceImpactPct.toFixed(2)}% price impact, the best of {v.tokens.length} versions.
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
  receipt: { backgroundColor: colors.bg, borderRadius: radius.md, padding: 14, gap: 8 },
  linkRow: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'center', paddingVertical: 4 },
  doneIcon: { width: 60, height: 60, borderRadius: 30, backgroundColor: colors.fairBg, alignItems: 'center', justifyContent: 'center' },
})
