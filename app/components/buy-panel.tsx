// Buy flow on the verdict screen: prepare (server builds an unsigned Jupiter swap) → review → the wallet signs
// and sends via Mobile Wallet Adapter → poll the server until the transaction is confirmed.
import { getBase64Encoder } from '@solana/kit'
import { useQueryClient } from '@tanstack/react-query'
import React, { useState } from 'react'
import { ActivityIndicator, Linking, Pressable, StyleSheet, Text, View } from 'react-native'
import { useSeekerWallet } from '@/components/seeker-wallet-provider'
import { colors } from '@/constants/theme'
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

function walletMessage(e: unknown) {
  const m = (e as Error)?.message ?? String(e)
  if (/declin|reject|cancel/i.test(m)) return 'You cancelled in the wallet. Nothing was bought.'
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
      setStep({ kind: 'error', message: walletMessage(e) })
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
          return setStep({ kind: 'done', buy: st.qty ? { ...buy, outAmountUi: st.qty } : buy, sig })
        }
        if (st.status === 'FAILED')
          return setStep({ kind: 'error', sig, message: 'The swap failed on-chain (price may have moved past 0.5%). Your USDC was not spent.' })
      } catch {}
    }
    setStep({ kind: 'error', sig, message: 'Still not confirmed after a minute. Check the transaction below before trying again.' })
  }

  const solscan = (sig: string) => (
    <Text style={s.link} onPress={() => Linking.openURL(`https://solscan.io/tx/${sig}`)}>
      View transaction on Solscan ›
    </Text>
  )

  return (
    <View style={s.panel}>
      {!account ? (
        <>
          <Btn
            title="Connect wallet to buy"
            onPress={() => {
              setStep({ kind: 'idle' })
              connect().catch((e) => {
                console.warn('wallet connect failed', e)
                setStep({ kind: 'error', message: walletMessage(e) })
              })
            }}
          />
          {step.kind === 'error' ? <Text style={[s.small, { color: colors.avoid, fontSize: 14 }]}>{step.message}</Text> : null}
        </>
      ) : step.kind === 'idle' ? (
        <>
          <Btn title={`Buy $${v.amountUsd} of ${best.symbol}`} onPress={() => void prepare()} />
          <Text style={s.small}>Paid in USDC. You review the exact amount before your wallet signs.</Text>
        </>
      ) : step.kind === 'preparing' ? (
        <Busy text="Getting a live quote…" />
      ) : step.kind === 'review' ? (
        <>
          <Text style={s.h}>Review your buy</Text>
          <Row k="You pay" val={`$${step.buy.amountUsd.toFixed(2)} USDC`} />
          <Row k="You get about" val={`${fmtTokens(step.buy.outAmountUi)} ${step.buy.symbol}`} />
          {step.buy.pricePerToken ? <Row k="Price per share" val={`$${step.buy.pricePerToken.toFixed(2)}`} /> : null}
          <Row k="Price impact" val={`${step.buy.priceImpactPct.toFixed(2)}%`} />
          <Row k="Max slippage" val={`${(step.buy.slippageBps / 100).toFixed(1)}%`} />
          <Row k="Issuer" val={step.buy.issuer} />
          {step.buy.route.length ? <Row k="Route" val={step.buy.route.join(' → ')} /> : null}
          {v.verdict.level === 'CAUTION' ? <Text style={[s.small, { color: colors.caution }]}>⚠ {v.verdict.text}</Text> : null}
          <View style={{ flexDirection: 'row', gap: 10, marginTop: 6 }}>
            <Btn title="Confirm in wallet" onPress={() => void sign(step.buy, step.at)} style={{ flex: 1 }} />
            <Btn title="Cancel" secondary onPress={() => setStep({ kind: 'idle' })} style={{ flex: 1 }} />
          </View>
        </>
      ) : step.kind === 'signing' ? (
        <Busy text="Approve the swap in your wallet…" />
      ) : step.kind === 'confirming' ? (
        <>
          <Busy text="Sent. Waiting for Solana to confirm…" />
          {solscan(step.sig)}
        </>
      ) : step.kind === 'done' ? (
        <>
          <Text style={[s.h, { color: colors.fair }]}>✓ Bought about {fmtTokens(step.buy.outAmountUi)} {step.buy.symbol}</Text>
          <Text style={s.small}>
            ${step.buy.amountUsd.toFixed(2)} at {step.buy.priceImpactPct.toFixed(2)}% price impact, the best of {v.tokens.length} versions.
          </Text>
          {solscan(step.sig)}
          <Btn title="Done" secondary onPress={() => setStep({ kind: 'idle' })} />
        </>
      ) : (
        <>
          <Text style={[s.small, { color: colors.avoid, fontSize: 14 }]}>{step.message}</Text>
          {step.sig ? solscan(step.sig) : null}
          <Btn title="Try again" secondary onPress={() => setStep({ kind: 'idle' })} />
        </>
      )}
    </View>
  )
}

function Btn({ title, onPress, secondary, style }: { title: string; onPress: () => void; secondary?: boolean; style?: object }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={[secondary ? s.secondary : s.primary, style]}>
      <Text style={secondary ? s.secondaryText : s.primaryText}>{title}</Text>
    </Pressable>
  )
}
const Busy = ({ text }: { text: string }) => (
  <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center', paddingVertical: 6 }}>
    <ActivityIndicator />
    <Text style={s.muted}>{text}</Text>
  </View>
)
const Row = ({ k, val }: { k: string; val: string }) => (
  <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}>
    <Text style={s.muted}>{k}</Text>
    <Text style={s.val}>{val}</Text>
  </View>
)

const s = StyleSheet.create({
  panel: { backgroundColor: colors.card, borderRadius: 14, padding: 14, gap: 8, borderWidth: 1, borderColor: colors.border },
  h: { fontSize: 17, fontWeight: '700', color: colors.text },
  val: { color: colors.text, fontWeight: '600', flexShrink: 1, textAlign: 'right' },
  small: { color: colors.muted, fontSize: 12 },
  muted: { color: colors.muted },
  link: { color: colors.primary, fontWeight: '600' },
  primary: { backgroundColor: colors.primary, borderRadius: 12, paddingVertical: 14, alignItems: 'center' },
  primaryText: { color: '#fff', fontWeight: '700', fontSize: 16 },
  secondary: { borderWidth: 1, borderColor: colors.border, borderRadius: 12, paddingVertical: 14, alignItems: 'center' },
  secondaryText: { color: colors.text, fontWeight: '600', fontSize: 16 },
})
