import { Linking, Pressable, Text } from 'react-native'
import { colors } from '@/constants/theme'

/** Required on every screen that shows CoinGecko data. */
export function Attribution() {
  return (
    <Pressable accessibilityRole="link" onPress={() => void Linking.openURL('https://www.coingecko.com/en/api')} hitSlop={8}>
      <Text style={{ color: colors.muted, fontSize: 12, textAlign: 'center', paddingVertical: 12 }}>
        Data by <Text style={{ textDecorationLine: 'underline' }}>Coingecko API</Text>
      </Text>
    </Pressable>
  )
}
