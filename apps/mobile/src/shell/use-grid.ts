import { useWindowDimensions } from 'react-native'
import { cellWidth, type Grid, gridColumns } from './layout'

export const useGrid = (grid: Grid) => {
  const width = useWindowDimensions().width
  const columns = gridColumns(width, grid)
  return { columns, cell: cellWidth(width, columns, grid.gap) }
}
