import { CameraView, useCameraPermissions } from 'expo-camera'
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator'
import { router, Stack } from 'expo-router'
import React, { useRef, useState } from 'react'
import { ActivityIndicator, Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { api, SnapResult } from '@/lib/api'
import { colors } from '@/constants/theme'

type Mode = 'product' | 'receipt'

export default function SnapScreen() {
  const [perm, requestPerm] = useCameraPermissions()
  const cam = useRef<CameraView>(null)
  const [mode, setMode] = useState<Mode>('product')
  const [busy, setBusy] = useState(false)
  const [photo, setPhoto] = useState<string | null>(null)
  const [result, setResult] = useState<SnapResult | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function capture() {
    if (!cam.current || busy) return
    setBusy(true)
    setError(null)
    setResult(null)
    try {
      const shot = await cam.current.takePictureAsync({ quality: 0.8, skipProcessing: true })
      // ~768 px long edge keeps uploads small and fast
      const ctx = ImageManipulator.manipulate(shot.uri)
      ctx.resize(shot.width >= shot.height ? { width: 768 } : { height: 768 })
      const img = await (await ctx.renderAsync()).saveAsync({ compress: 0.7, format: SaveFormat.JPEG, base64: true })
      setPhoto(img.uri)
      if (!img.base64) throw new Error('Could not read the photo. Try again.')
      setResult(await api.snap(img.base64, mode))
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  function reset() {
    setPhoto(null)
    setResult(null)
    setError(null)
  }

  if (!perm) return <View style={s.center} />
  if (!perm.granted) {
    return (
      <View style={[s.center, { padding: 24, gap: 12 }]}>
        <Stack.Screen options={{ title: 'Snap' }} />
        <Text style={s.h}>Camera access</Text>
        <Text style={s.mutedCenter}>Point your camera at things you use (a Coke bottle, a receipt) and Fairshare finds the company. Photos are not stored.</Text>
        <Pressable style={s.primary} onPress={() => void requestPerm()}>
          <Text style={s.primaryText}>Allow camera</Text>
        </Pressable>
        <Pressable onPress={() => router.back()}>
          <Text style={s.link}>Search instead</Text>
        </Pressable>
      </View>
    )
  }

  // Result view
  if (photo) {
    const cands = result?.candidates ?? []
    const top = cands[0]
    return (
      <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={{ padding: 16, gap: 12 }}>
        <Stack.Screen options={{ title: 'Snap' }} />
        <Image source={{ uri: photo }} style={s.preview} resizeMode="cover" />
        {busy ? (
          <View style={{ alignItems: 'center', gap: 8, padding: 16 }}>
            <ActivityIndicator />
            <Text style={s.muted}>Recognising brands…</Text>
          </View>
        ) : error ? (
          <Text style={{ color: colors.avoid }}>{error}</Text>
        ) : top ? (
          <>
            <Text style={s.h}>
              Looks like <Text style={{ color: colors.primary }}>{top.brand}</Text>
            </Text>
            {top.detected.toLowerCase() !== top.brand.toLowerCase() ? (
              <Text style={s.muted}>
                Saw “{top.detected}”, which is part of {top.brand} ({top.ticker}).
              </Text>
            ) : null}
            {cands.map((c, i) => (
              <Pressable key={c.rwaId} style={[s.row, i === 0 && { borderColor: colors.primary, borderWidth: 2 }]} onPress={() => router.replace({ pathname: '/verdict/[rwaId]', params: { rwaId: c.rwaId } })}>
                <View style={{ flex: 1 }}>
                  <Text style={s.rowTitle}>{c.brand}</Text>
                  <Text style={s.muted}>
                    {c.ticker} · {Math.round(c.confidence * 100)}% sure
                  </Text>
                </View>
                <Text style={s.rowCta}>See verdict ›</Text>
              </Pressable>
            ))}
          </>
        ) : (
          <>
            <Text style={s.h}>No match</Text>
            <Text style={s.muted}>
              {result?.unmatched.length
                ? `Saw ${result.unmatched.join(', ')}, but there’s no tokenized stock for it on Solana yet.`
                : 'Couldn’t recognise a brand. Try closer, with the logo in view.'}
            </Text>
          </>
        )}
        {!busy ? (
          <View style={{ flexDirection: 'row', gap: 12, marginTop: 4 }}>
            <Pressable style={[s.primary, { flex: 1 }]} onPress={reset}>
              <Text style={s.primaryText}>Snap again</Text>
            </Pressable>
            <Pressable style={[s.secondary, { flex: 1 }]} onPress={() => router.back()}>
              <Text style={s.secondaryText}>Search instead</Text>
            </Pressable>
          </View>
        ) : null}
      </ScrollView>
    )
  }

  // Viewfinder
  return (
    <View style={{ flex: 1, backgroundColor: '#000' }}>
      <Stack.Screen options={{ headerShown: false }} />
      <CameraView ref={cam} style={{ flex: 1 }} facing="back" />
      <View style={s.topBar}>
        <Pressable onPress={() => router.back()} hitSlop={12}>
          <Text style={s.close}>✕</Text>
        </Pressable>
        <View style={s.modes}>
          {(['product', 'receipt'] as Mode[]).map((m) => (
            <Pressable key={m} onPress={() => setMode(m)} style={[s.mode, mode === m && s.modeOn]}>
              <Text style={[s.modeText, mode === m && { color: '#000' }]}>{m === 'product' ? 'Product' : 'Receipt'}</Text>
            </Pressable>
          ))}
        </View>
        <View style={{ width: 24 }} />
      </View>
      <View style={s.bottom}>
        <Text style={s.hint}>{mode === 'product' ? 'Point at a product, logo or store' : 'Fit the receipt in the frame'}</Text>
        <Pressable onPress={() => void capture()} style={s.shutter} accessibilityLabel="Take photo">
          <View style={s.shutterInner} />
        </Pressable>
      </View>
    </View>
  )
}

const s = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bg },
  h: { fontSize: 22, fontWeight: '800', color: colors.text },
  muted: { color: colors.muted },
  mutedCenter: { color: colors.muted, textAlign: 'center' },
  link: { color: colors.primary, fontWeight: '600', padding: 8 },
  primary: { backgroundColor: colors.primary, borderRadius: 12, paddingVertical: 14, paddingHorizontal: 20, alignItems: 'center' },
  primaryText: { color: '#fff', fontWeight: '700', fontSize: 16 },
  secondary: { backgroundColor: colors.card, borderRadius: 12, paddingVertical: 14, alignItems: 'center', borderWidth: 1, borderColor: colors.border },
  secondaryText: { color: colors.text, fontWeight: '700', fontSize: 16 },
  preview: { width: '100%', aspectRatio: 3 / 4, borderRadius: 14, backgroundColor: colors.border },
  row: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.card, borderRadius: 12, padding: 14, borderColor: colors.border, borderWidth: 1 },
  rowTitle: { fontSize: 17, fontWeight: '600', color: colors.text },
  rowCta: { color: colors.primary, fontWeight: '600' },
  topBar: { position: 'absolute', top: 48, left: 16, right: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  close: { color: '#fff', fontSize: 24 },
  modes: { flexDirection: 'row', backgroundColor: 'rgba(0,0,0,0.5)', borderRadius: 999, padding: 4 },
  mode: { paddingHorizontal: 14, paddingVertical: 6, borderRadius: 999 },
  modeOn: { backgroundColor: '#fff' },
  modeText: { color: '#fff', fontWeight: '600' },
  bottom: { position: 'absolute', bottom: 48, left: 0, right: 0, alignItems: 'center', gap: 16 },
  hint: { color: '#fff', backgroundColor: 'rgba(0,0,0,0.5)', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999 },
  shutter: { width: 78, height: 78, borderRadius: 39, borderWidth: 4, borderColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  shutterInner: { width: 62, height: 62, borderRadius: 31, backgroundColor: '#fff' },
})
