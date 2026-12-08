import { Spacing } from '@trimo/theme'

export const TABLET_MIN_SIDE = 600

export const READABLE_WIDTH = 720

export const isTablet = (size: { width: number; height: number }) =>
  Math.min(size.width, size.height) >= TABLET_MIN_SIDE

export const isWide = (width: number) => width >= TABLET_MIN_SIDE

export type Grid = { columns: number; minCell: number; gap: number }

export const gridColumns = (width: number, grid: Grid) =>
  Math.max(
    grid.columns,
    Math.floor((width - Spacing.lg * 2 + grid.gap) / (grid.minCell + grid.gap))
  )

export const cellWidth = (width: number, columns: number, gap: number) =>
  (width - Spacing.lg * 2 - gap * (columns - 1)) / columns

export const readable = {
  width: '100%',
  maxWidth: READABLE_WIDTH,
  alignSelf: 'center',
} as const
