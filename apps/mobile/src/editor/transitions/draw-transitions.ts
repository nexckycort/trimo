import { PaintStyle, Skia, type SkCanvas } from '@shopify/react-native-skia'
import type { PlacedClip, TrimEdge } from '@trimo/core'
import { media, type Palette } from '@trimo/theme'
import { CLIP_GAP, TRACK_HEIGHT, TRACK_TOP } from '../timeline/geometry'
import { showsCut, TRANSITION_BUTTON } from './cut-geometry'

const BUTTON_RADIUS = 5
const GLYPH = 4

export type TransitionPaints = ReturnType<typeof makeTransitionPaints>

export const makeTransitionPaints = (colors: Palette) => {
  const button = Skia.Paint()
  button.setColor(Skia.Color(media.foreground))
  button.setAntiAlias(true)
  const applied = Skia.Paint()
  applied.setColor(Skia.Color(colors.primary))
  applied.setAntiAlias(true)
  const ring = Skia.Paint()
  ring.setColor(Skia.Color(colors.selection))
  ring.setStyle(PaintStyle.Stroke)
  ring.setStrokeWidth(2)
  ring.setAntiAlias(true)
  const glyph = Skia.Paint()
  glyph.setColor(Skia.Color(media.inverse))
  glyph.setAntiAlias(true)
  const appliedGlyph = Skia.Paint()
  appliedGlyph.setColor(Skia.Color(colors.primaryForeground))
  appliedGlyph.setAntiAlias(true)
  const overlap = Skia.Paint()
  overlap.setColor(Skia.Color(colors.primary))
  overlap.setAlphaf(0.22)
  const bowtie =
    Skia.Path.MakeFromSVGString(
      `M${-GLYPH} ${-GLYPH}L0 0L${-GLYPH} ${GLYPH}ZM${GLYPH} ${-GLYPH}L0 0L${GLYPH} ${GLYPH}Z`
    ) ?? Skia.Path.Make()
  const rect = Skia.XYWHRect(0, 0, 0, 0)
  return {
    button,
    applied,
    ring,
    glyph,
    appliedGlyph,
    overlap,
    bowtie,
    rect,
    box: { rect, rx: BUTTON_RADIUS, ry: BUTTON_RADIUS },
  }
}

export const drawTransitions = (
  canvas: SkCanvas,
  input: {
    first: number
    limit: number
    clips: readonly PlacedClip[]
    width: number
    selectedIndex: number
    selectedCutIndex: number
    paints: TransitionPaints
    edgePx: (index: number, side: TrimEdge) => number
  }
) => {
  'worklet'
  const paints = input.paints
  const centerY = TRACK_TOP + TRACK_HEIGHT / 2
  for (let index = input.first; index + 1 < input.limit; index++) {
    const clip = input.clips[index]!
    const left = input.edgePx(index + 1, 'start')
    const right = input.edgePx(index, 'end') + CLIP_GAP
    if (right < 0 || left > input.width) continue
    if (right - left > CLIP_GAP) {
      paints.rect.setXYWH(left, TRACK_TOP, right - left, TRACK_HEIGHT)
      canvas.drawRect(paints.rect, paints.overlap)
    }
    if (!showsCut(input.clips, index, input.selectedIndex)) continue
    const centerX = (left + right) / 2
    paints.rect.setXYWH(
      centerX - TRANSITION_BUTTON / 2,
      centerY - TRANSITION_BUTTON / 2,
      TRANSITION_BUTTON,
      TRANSITION_BUTTON
    )
    canvas.drawRRect(
      paints.box,
      clip.transitionUs > 0 ? paints.applied : paints.button
    )
    if (index === input.selectedCutIndex)
      canvas.drawRRect(paints.box, paints.ring)
    canvas.save()
    canvas.translate(centerX, centerY)
    canvas.drawPath(
      paints.bowtie,
      clip.transitionUs > 0 ? paints.appliedGlyph : paints.glyph
    )
    canvas.restore()
  }
}
