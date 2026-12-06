const dark = {
  background: '#0B0B0F',
  foreground: '#F4F4F8',
  card: '#16161D',
  popover: '#20202A',
  muted: '#20202A',
  mutedForeground: '#9A9AAE',
  border: '#2C2C38',
  primary: '#5B8CFF',
  primaryForeground: '#FFFFFF',
  primarySubtle: 'rgba(91, 140, 255, 0.28)',
  destructive: '#FF5A5F',
  destructiveForeground: '#FFFFFF',
  destructiveSubtle: 'rgba(255, 90, 95, 0.14)',
  pressed: 'rgba(255, 255, 255, 0.08)',
  ripple: 'rgba(255, 255, 255, 0.12)',
  rippleOnPrimary: 'rgba(255, 255, 255, 0.25)',
  scrim: 'rgba(0, 0, 0, 0.6)',
  menuScrim: 'rgba(0, 0, 0, 0.3)',
  shadow: 'rgba(0, 0, 0, 0.45)',
  thumb: '#F4F4F8',
  thumbShadow: 'rgba(0, 0, 0, 0.4)',
  playhead: '#FFFFFF',
  clip: '#2A2A36',
  selection: '#FFFFFF',
  audioLane: '#1F7A63',
  textLane: '#6B4FC8',
  overlayLane: '#B5652E',
  filterLane: '#B8437A',
  laneLabel: '#F4F4F8',
  laneAccent: 'rgba(255, 255, 255, 0.55)',
  keyframe: '#FF3B5C',
}

export type Palette = Record<keyof typeof dark, string>

const light: Palette = {
  background: '#F2F2F6',
  foreground: '#111118',
  card: '#FFFFFF',
  popover: '#FFFFFF',
  muted: '#E6E6EE',
  mutedForeground: '#62627A',
  border: '#D6D6E0',
  primary: '#3366E8',
  primaryForeground: '#FFFFFF',
  primarySubtle: 'rgba(51, 102, 232, 0.16)',
  destructive: '#D92D33',
  destructiveForeground: '#FFFFFF',
  destructiveSubtle: 'rgba(217, 45, 51, 0.12)',
  pressed: 'rgba(0, 0, 0, 0.05)',
  ripple: 'rgba(0, 0, 0, 0.1)',
  rippleOnPrimary: 'rgba(255, 255, 255, 0.25)',
  scrim: 'rgba(0, 0, 0, 0.4)',
  menuScrim: 'rgba(0, 0, 0, 0.15)',
  shadow: 'rgba(17, 17, 24, 0.14)',
  thumb: '#FFFFFF',
  thumbShadow: 'rgba(17, 17, 24, 0.25)',
  playhead: '#111118',
  clip: '#CFCFDA',
  selection: '#111118',
  audioLane: '#1F7A63',
  textLane: '#6B4FC8',
  overlayLane: '#A85A26',
  filterLane: '#B8437A',
  laneLabel: '#FFFFFF',
  laneAccent: 'rgba(255, 255, 255, 0.7)',
  keyframe: '#E8264A',
}

export const themes = { light, dark }

export type ThemeName = keyof typeof themes

export const media = {
  frame: '#000000',
  foreground: '#FFFFFF',
  mutedForeground: '#9A9AAE',
  inverse: '#000000',
  guide: '#3EA6FF',
  scrim: 'rgba(0, 0, 0, 0.6)',
  dim: 'rgba(0, 0, 0, 0.55)',
  softScrim: 'rgba(0, 0, 0, 0.45)',
  textShadow: 'rgba(0, 0, 0, 0.5)',
  handleShadow: 'rgba(0, 0, 0, 0.45)',
  line: 'rgba(255, 255, 255, 0.45)',
}

export const TEXT_COLORS = [
  { key: 'white', hex: '#ffffff' },
  { key: 'black', hex: '#000000' },
  { key: 'yellow', hex: '#ffd60a' },
  { key: 'red', hex: '#ff453a' },
  { key: 'blue', hex: '#0a84ff' },
] as const

export const Spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24 } as const
