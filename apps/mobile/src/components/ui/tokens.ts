import { Colors, Spacing } from '@/constants/theme'

export const color = {
  background: Colors.background,
  surface: Colors.surface,
  popover: Colors.surfaceRaised,
  border: Colors.border,
  foreground: Colors.text,
  mutedForeground: Colors.textSecondary,
  primary: Colors.primary,
  primaryForeground: Colors.onPrimary,
  destructive: Colors.destructive,
  destructiveForeground: Colors.onPrimary,
  destructiveSubtle: 'rgba(255, 90, 95, 0.14)',
  pressed: 'rgba(255, 255, 255, 0.08)',
  ripple: 'rgba(255, 255, 255, 0.12)',
  scrim: 'rgba(0, 0, 0, 0.6)',
  menuScrim: 'rgba(0, 0, 0, 0.3)',
} as const

export const space = Spacing

export const radius = { sm: 8, md: 12, lg: 16, xl: 24, full: 999 } as const

export const font = {
  title: { fontSize: 20, fontWeight: '700', lineHeight: 26 },
  body: { fontSize: 15, fontWeight: '400', lineHeight: 21 },
  label: { fontSize: 13, fontWeight: '600', lineHeight: 18 },
  button: { fontSize: 16, fontWeight: '600' },
} as const

export const motion = { enterMs: 200, exitMs: 150, shift: 8, scale: 0.95 }

export const MIN_TOUCH = 44

export const shadow = '0 12px 32px rgba(0, 0, 0, 0.5)'
