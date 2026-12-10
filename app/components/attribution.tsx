import { Linking, Pressable, Text } from 'react-native'
import { colors, fonts } from '@/constants/theme'

/** Required on every screen that shows Coingecko data: approved wording from the Coingecko attribution guide. */
export function Attribution() {
  return (
    <Pressable accessibilityRole="link" onPress={() => void Linking.openURL('https://www.coingecko.com/en/api/?utm_source=fairshare&utm_medium=referral')} hitSlop={8}>
      <Text style={{ color: colors.muted, fontFamily: fonts.medium, fontSize: 12, textAlign: 'center', paddingVertical: 14 }}>
        Powered by <Text style={{ textDecorationLine: 'underline' }}>Coingecko API</Text>
      </Text>
    </Pressable>
  )
}
