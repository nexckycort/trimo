import { Radius, Spacing } from '@trimo/theme'
import { fontFamily } from '@/theme/fonts'

export const space = Spacing

export const radius = {
  sm: 8,
  md: Radius.thumbnail,
  lg: 16,
  xl: Radius.sheet,
  full: Radius.pill,
} as const

export const font = {
  title: {
    fontFamily: fontFamily.ui,
    fontSize: 20,
    fontWeight: '700',
    lineHeight: 26,
  },
  body: {
    fontFamily: fontFamily.ui,
    fontSize: 15,
    fontWeight: '400',
    lineHeight: 21,
  },
  label: {
    fontFamily: fontFamily.ui,
    fontSize: 13,
    fontWeight: '600',
    lineHeight: 18,
  },
  button: { fontFamily: fontFamily.ui, fontSize: 16, fontWeight: '600' },
} as const

export const motion = { enterMs: 200, exitMs: 150, shift: 8, scale: 0.95 }

export const MIN_TOUCH = 48
