import { Spacing } from '@trimo/theme'

export const CARD_COLUMNS = 4
export const CARD_ROWS = 2
export const CARD_GAP = Spacing.sm
const MIN_CARD = 64

export const fitFilterCards = (width: number, room: number) => {
  const inner = width - Spacing.sm * 2
  const sizeFor = (columns: number) =>
    Math.floor((inner - CARD_GAP * (columns - 1)) / columns)
  const full = sizeFor(CARD_COLUMNS)
  const columns =
    room > 0 && room < full
      ? Math.min(
          Math.ceil((inner + CARD_GAP) / (room + CARD_GAP)),
          Math.floor((inner + CARD_GAP) / (MIN_CARD + CARD_GAP))
        )
      : CARD_COLUMNS
  return {
    size: sizeFor(columns),
    columns,
    height: full * CARD_ROWS + CARD_GAP * (CARD_ROWS - 1),
  }
}
