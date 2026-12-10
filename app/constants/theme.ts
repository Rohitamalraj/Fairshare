// Fairshare design tokens, dark: near-black ink, warm paper text, a lime highlight, money green / signal red.
// Headings and numbers in Space Grotesk; body in Inter.

export const colors = {
  bg: '#0A0A0B', // ink
  card: '#141416',
  raised: '#1A1A1D', // hero cards, tab bar: one step above cards
  tile: '#1F1F23', // quiet surfaces: chips, inputs, stat wells
  tilePressed: '#2A2A2F',
  text: '#F4F1EA', // warm paper
  muted: '#9B978D',
  faint: '#5F5C56',
  border: '#232327',

  ink: '#0A0A0B', // for text and icons sitting on lime
  lime: '#D5F55B', // signature highlight
  limeSoft: '#1E230C',

  primary: '#D5F55B', // primary buttons: lime with ink text
  onPrimary: '#0A0A0B',
  primaryDeep: '#D5F55B', // links and accents
  primarySoft: '#21270D',

  up: '#3DDC84',
  down: '#FF6B5A',

  fair: '#3DDC84',
  fairBg: '#0F2619',
  caution: '#F5B841',
  cautionBg: '#2A210E',
  avoid: '#FF6B5A',
  avoidBg: '#2D1411',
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

