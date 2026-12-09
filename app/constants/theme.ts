export const colors = {
  bg: '#F6F7F9',
  card: '#FFFFFF',
  text: '#14161A',
  muted: '#5F6672',
  border: '#E3E6EB',
  primary: '#1F5EFF',
  fair: '#1B7A3D',
  fairBg: '#E6F4EA',
  caution: '#8A5A00',
  cautionBg: '#FFF4D6',
  avoid: '#B3261E',
  avoidBg: '#FDE7E5',
}

export const levelStyle = {
  FAIR: { fg: colors.fair, bg: colors.fairBg, label: 'Fair', icon: '●' },
  CAUTION: { fg: colors.caution, bg: colors.cautionBg, label: 'Caution', icon: '▲' },
  AVOID: { fg: colors.avoid, bg: colors.avoidBg, label: 'Avoid', icon: '■' },
} as const
