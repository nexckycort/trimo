import { Spacing } from '@trimo/theme'

export const CARD_COLUMNS = 4
export const CARD_ROWS = 2
export const CARD_GAP = Spacing.sm
const MIN_CARD = 54

export const fitFilterCards = (width: number, room: number) => {
  const inner = width - Spacing.sm * 2
  const sizeFor = (columns: number) =>
    Math.floor((inner - CARD_GAP * (columns - 1)) / columns)
  const full = sizeFor(CARD_COLUMNS)
  const height = full * CARD_ROWS + CARD_GAP * (CARD_ROWS - 1)
  const columns =
    room > 0 && room < full
      ? Math.min(
          Math.ceil((inner + CARD_GAP) / (room + CARD_GAP)),
          Math.floor((inner + CARD_GAP) / (MIN_CARD + CARD_GAP))
        )
      : CARD_COLUMNS
  const size =
    room > 0
      ? Math.min(sizeFor(columns), Math.max(MIN_CARD, Math.floor(room)))
      : full
  const rows = Math.max(1, Math.floor((room + CARD_GAP) / (size + CARD_GAP)))
  return {
    size,
    columns,
    height,
    visible: room > 0 ? rows * size + CARD_GAP * (rows - 1) : height,
  }
}
