import {
  ClipOp,
  type SkCanvas,
  type SkFont,
  Skia,
  type SkRect,
} from '@shopify/react-native-skia'
import type { Palette } from '@trimo/theme'
import { strings } from '@/i18n/strings'

const INSET = 8
const ICON_SIZE = 18
const ICON_VIEW = 24
const GAP = 4
const SPACING = 24
const VIDEO_OFF =
  'M21 6.5l-4 4V7c0-.55-.45-1-1-1H9.82L21 17.18V6.5zM3.27 2L2 3.27 4.73 6H4c-.55 0-1 .45-1 1v10c0 .55.45 1 1 1h12c.21 0 .39-.08.54-.18L19.73 21 21 19.73 3.27 2z'

export type UnavailablePaints = ReturnType<typeof makeUnavailablePaints>

export const makeUnavailablePaints = (colors: Palette, font: SkFont) => {
  const fill = Skia.Paint()
  fill.setColor(Skia.Color(colors.muted))
  const ink = Skia.Paint()
  ink.setColor(Skia.Color(colors.mutedForeground))
  ink.setAntiAlias(true)
  const label = strings.editor.unavailable
  return {
    fill,
    ink,
    font,
    label,
    icon: Skia.Path.MakeFromSVGString(VIDEO_OFF) ?? Skia.Path.Make(),
    everyPx: INSET + ICON_SIZE + GAP + font.measureText(label).width + SPACING,
  }
}

export const drawUnavailable = (
  canvas: SkCanvas,
  bounds: SkRect,
  viewWidth: number,
  paints: UnavailablePaints
) => {
  'worklet'
  const middle = bounds.y + bounds.height / 2
  const right = Math.min(bounds.x + bounds.width, viewWidth)
  const hidden = Math.max(0, Math.floor(-bounds.x / paints.everyPx))
  canvas.save()
  canvas.clipRect(bounds, ClipOp.Intersect, true)
  for (
    let x = bounds.x + hidden * paints.everyPx;
    x < right;
    x += paints.everyPx
  ) {
    canvas.save()
    canvas.translate(x + INSET, middle - ICON_SIZE / 2)
    canvas.scale(ICON_SIZE / ICON_VIEW, ICON_SIZE / ICON_VIEW)
    canvas.drawPath(paints.icon, paints.ink)
    canvas.restore()
    canvas.drawText(
      paints.label,
      x + INSET + ICON_SIZE + GAP,
      middle + paints.font.getSize() * 0.35,
      paints.ink,
      paints.font
    )
  }
  canvas.restore()
}
