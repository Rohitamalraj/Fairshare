// Fairshare design tokens: warm paper + ink, a lime highlight, money green / signal red.
// Headings and numbers in Space Grotesk; body in Inter.

export const colors = {
  bg: '#F4F1EA', // warm paper
  card: '#FFFFFF',
  tile: '#ECE8DE', // quiet surfaces: chips, inputs, stat wells
  tilePressed: '#E2DDD0',
  text: '#0F0F10', // ink
  muted: '#6A665D',
  faint: '#A39E92',
  border: '#E4DFD3',

  ink: '#0F0F10',
  lime: '#D5F55B', // signature highlight
  limeSoft: '#F1FBD0',

  primary: '#0F0F10', // primary buttons: ink with white text
  onPrimary: '#FFFFFF',
  primaryDeep: '#0B7A4B', // links and accents on white
  primarySoft: '#E5F4EA',

  up: '#0A8A4C',
  down: '#D4412C',

  fair: '#0A8A4C',
  fairBg: '#E3F4E8',
  caution: '#9A6200',
  cautionBg: '#FCEFD2',
  avoid: '#C8372A',
  avoidBg: '#FBE6E2',
}

export const radius = { sm: 10, md: 14, lg: 22, xl: 30, pill: 999 }
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24 }

export const fonts = {
  regular: 'Inter_400Regular',
  medium: 'Inter_500Medium',
  semibold: 'Inter_600SemiBold',
  bold: 'Inter_700Bold',
  heavy: 'Inter_800ExtraBold',
  display: 'SpaceGrotesk_700Bold',
  displayMedium: 'SpaceGrotesk_500Medium',
}

export const type = {
  display: { fontFamily: fonts.display, fontSize: 38, lineHeight: 42, letterSpacing: -1.4, color: colors.text },
  h1: { fontFamily: fonts.display, fontSize: 28, lineHeight: 33, letterSpacing: -0.9, color: colors.text },
  h2: { fontFamily: fonts.display, fontSize: 20, lineHeight: 25, letterSpacing: -0.4, color: colors.text },
  title: { fontFamily: fonts.semibold, fontSize: 16, lineHeight: 21, letterSpacing: -0.1, color: colors.text },
  number: { fontFamily: fonts.display, fontSize: 16, lineHeight: 21, letterSpacing: -0.2, color: colors.text },
  body: { fontFamily: fonts.regular, fontSize: 15, lineHeight: 21, color: colors.text },
  muted: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 19, color: colors.muted },
  caption: { fontFamily: fonts.medium, fontSize: 12, lineHeight: 16, color: colors.muted },
  label: { fontFamily: fonts.displayMedium, fontSize: 12, lineHeight: 16, letterSpacing: 0.8, color: colors.muted },
} as const

export const levelStyle = {
  FAIR: { fg: colors.fair, bg: colors.fairBg, label: 'Fair price', icon: 'checkmark-circle' },
  CAUTION: { fg: colors.caution, bg: colors.cautionBg, label: 'Caution', icon: 'alert-circle' },
  AVOID: { fg: colors.avoid, bg: colors.avoidBg, label: 'Avoid', icon: 'close-circle' },
} as const

/** Bottom padding for tab screens so content clears the floating tab bar. */
export const TAB_SPACE = 120

