export type Rect = { x: number; y: number; width: number; height: number }
export type Size = { width: number; height: number }
export type Insets = {
  top: number
  right: number
  bottom: number
  left: number
}
export type MenuAlign = 'start' | 'center' | 'end'
export type MenuSide = 'top' | 'bottom'

export const menuPosition = ({
  anchor,
  menu,
  screen,
  insets,
  align,
  sideOffset,
  margin,
}: {
  anchor: Rect
  menu: Size
  screen: Size
  insets: Insets
  align: MenuAlign
  sideOffset: number
  margin: number
}) => {
  const minTop = insets.top + margin
  const maxBottom = screen.height - insets.bottom - margin
  const below = anchor.y + anchor.height + sideOffset
  const above = anchor.y - sideOffset - menu.height
  const side: MenuSide =
    below + menu.height <= maxBottom ||
    (above < minTop && maxBottom - below >= above + menu.height - minTop)
      ? 'bottom'
      : 'top'
  return {
    side,
    top: clamp(
      side === 'bottom' ? below : above,
      minTop,
      maxBottom - menu.height
    ),
    left: clamp(
      alignedLeft(anchor, menu.width, align),
      insets.left + margin,
      screen.width - insets.right - margin - menu.width
    ),
  }
}

const alignedLeft = (anchor: Rect, width: number, align: MenuAlign) => {
  if (align === 'start') return anchor.x
  if (align === 'end') return anchor.x + anchor.width - width
  return anchor.x + (anchor.width - width) / 2
}

const clamp = (value: number, min: number, max: number) =>
  Math.max(min, Math.min(value, max))
