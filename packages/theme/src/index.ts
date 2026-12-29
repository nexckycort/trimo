const dark = {
  background: '#0A0B0A',
  foreground: '#FAFAFA',
  card: '#191A1B',
  popover: '#28292B',
  muted: '#28292B',
  mutedForeground: '#B6B8BA',
  border: '#34363A',
  primary: '#CDFF3D',
  primaryForeground: '#0A0B0A',
  primarySubtle: 'rgba(205, 255, 61, 0.2)',
  tint: '#CDFF3D',
  destructive: '#FF776F',
  destructiveForeground: '#0A0B0A',
  destructiveSubtle: 'rgba(255, 119, 111, 0.14)',
  pressed: 'rgba(255, 255, 255, 0.08)',
  ripple: 'rgba(255, 255, 255, 0.12)',
  rippleOnPrimary: 'rgba(10, 11, 10, 0.18)',
  scrim: 'rgba(0, 0, 0, 0.6)',
  menuScrim: 'rgba(0, 0, 0, 0.3)',
  shadow: 'rgba(0, 0, 0, 0.45)',
  thumb: '#FAFAFA',
  thumbShadow: 'rgba(0, 0, 0, 0.4)',
  playhead: '#FFFFFF',
  clip: '#28292B',
  selection: '#CDFF3D',
  audioLane: '#22DCC4',
  textLane: '#B794FA',
  overlayLane: '#FFB15C',
  filterLane: '#FF8FC8',
  laneLabel: '#0A0B0A',
  laneAccent: 'rgba(10, 11, 10, 0.5)',
  keyframe: '#FF776F',
}

export type Palette = Record<keyof typeof dark, string>

const light: Palette = {
  background: '#F5F6F2',
  foreground: '#0A0B0A',
  card: '#FFFFFF',
  popover: '#FFFFFF',
  muted: '#E7E9E3',
  mutedForeground: '#5C5F5A',
  border: '#D5D8CF',
  primary: '#CDFF3D',
  primaryForeground: '#0A0B0A',
  primarySubtle: 'rgba(160, 214, 0, 0.28)',
  tint: '#4A6800',
  destructive: '#D63A32',
  destructiveForeground: '#FFFFFF',
  destructiveSubtle: 'rgba(214, 58, 50, 0.12)',
  pressed: 'rgba(0, 0, 0, 0.05)',
  ripple: 'rgba(0, 0, 0, 0.1)',
  rippleOnPrimary: 'rgba(10, 11, 10, 0.18)',
  scrim: 'rgba(0, 0, 0, 0.4)',
  menuScrim: 'rgba(0, 0, 0, 0.15)',
  shadow: 'rgba(10, 11, 10, 0.14)',
  thumb: '#FFFFFF',
  thumbShadow: 'rgba(10, 11, 10, 0.25)',
  playhead: '#0A0B0A',
  clip: '#D5D8CF',
  selection: '#4A6800',
  audioLane: '#14C4AE',
  textLane: '#A47FF2',
  overlayLane: '#F59E4A',
  filterLane: '#F27AB8',
  laneLabel: '#0A0B0A',
  laneAccent: 'rgba(10, 11, 10, 0.5)',
  keyframe: '#D63A32',
}

export const themes = { light, dark }

export type ThemeName = keyof typeof themes

export const media = {
  frame: '#000000',
  foreground: '#FFFFFF',
  mutedForeground: '#B6B8BA',
  inverse: '#000000',
  guide: '#CDFF3D',
  scrim: 'rgba(0, 0, 0, 0.6)',
  dim: 'rgba(0, 0, 0, 0.55)',
  softScrim: 'rgba(0, 0, 0, 0.45)',
  textShadow: 'rgba(0, 0, 0, 0.5)',
  handleShadow: 'rgba(0, 0, 0, 0.45)',
  line: 'rgba(255, 255, 255, 0.45)',
}

export const textPalette = { white: '#ffffff', blue: '#0a84ff' } as const

export const TEXT_COLORS = [
  { key: 'white', hex: textPalette.white },
  { key: 'black', hex: '#000000' },
  { key: 'yellow', hex: '#ffd60a' },
  { key: 'red', hex: '#ff453a' },
  { key: 'blue', hex: textPalette.blue },
] as const

export const Spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
} as const

export const Radius = { clip: 6, thumbnail: 12, sheet: 20, pill: 999 } as const

export const KEY_COLORS = [
  { key: 'green', hex: '#00ff00' },
  { key: 'screenGreen', hex: '#00b140' },
  { key: 'blue', hex: '#0000ff' },
  { key: 'screenBlue', hex: '#0047bb' },
  { key: 'magenta', hex: '#ff00ff' },
] as const

export const BACKGROUND_OPTIONS = [
  { name: 'black', color: '#000000' },
  { name: 'white', color: '#ffffff' },
  { name: 'gray', color: '#808080' },
  { name: 'blue', color: '#5b8cff' },
  { name: 'pink', color: '#ff3b5c' },
] as const

export const FILTER_GRADIENTS = {
  mono: ['#EDEDED', '#2E2E2E'],
  sepia: ['#EAD6AE', '#5E4126'],
  vivid: ['#FF3D7F', '#2F6BFF'],
  warm: ['#FFD08A', '#D2502A'],
  cool: ['#A6DCFF', '#2850C8'],
  fade: ['#D8D2DE', '#7C7886'],
  goldenNight: ['#F6C35B', '#2A1A0E'],
  highSaturation: ['#FFB020', '#E0245E'],
  tealOrange: ['#FFA552', '#0E6E7A'],
  lasVegas: ['#FFD36B', '#22C3E6'],
  orangeGreen: ['#F29A4A', '#2F5E4E'],
  goodNight: ['#F0A050', '#101C3E'],
} as const
