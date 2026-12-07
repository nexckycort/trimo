import { Spacing } from '@trimo/theme'
import { useGrid } from '@/shell/use-grid'

const GRID = { columns: 3, minCell: 120, gap: Spacing.md }

export const useGridTile = () => {
  const grid = useGrid(GRID)
  return { columns: grid.columns, size: Math.floor(grid.cell) }
}
