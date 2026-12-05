import { Spacing } from '@/constants/theme'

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
