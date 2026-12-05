import { Spacing } from '@trimo/theme'
import { useWindowDimensions } from 'react-native'

export const GRID_COLUMNS = 3

export const useGridTile = () => {
  const window = useWindowDimensions()
  return Math.floor(
    (window.width - Spacing.lg * 2 - Spacing.md * (GRID_COLUMNS - 1)) /
      GRID_COLUMNS
  )
}
