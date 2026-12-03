import { PaintStyle, Skia, type SkCanvas } from '@shopify/react-native-skia'
import type { PlacedClip, TrimEdge } from '@trimo/core'
import { Colors } from '@/constants/theme'
import { CLIP_GAP, TRACK_HEIGHT, TRACK_TOP } from '../timeline/geometry'
import { showsCut, TRANSITION_BUTTON } from './cut-geometry'

const BUTTON_RADIUS = 5
const GLYPH = 4

export type TransitionPaints = ReturnType<typeof makeTransitionPaints>

export const makeTransitionPaints = () => {
  const button = Skia.Paint()
  button.setColor(Skia.Color(Colors.surfaceRaised))
  button.setAntiAlias(true)
  const applied = Skia.Paint()
  applied.setColor(Skia.Color(Colors.primary))
  applied.setAntiAlias(true)
  const ring = Skia.Paint()
  ring.setColor(Skia.Color(Colors.clipSelected))
  ring.setStyle(PaintStyle.Stroke)
  ring.setStrokeWidth(2)
  ring.setAntiAlias(true)
  const glyph = Skia.Paint()
  glyph.setColor(Skia.Color(Colors.text))
  glyph.setAntiAlias(true)
  const overlap = Skia.Paint()
  overlap.setColor(Skia.Color(Colors.primary))
  overlap.setAlphaf(0.22)
  const bowtie =
    Skia.Path.MakeFromSVGString(
      `M${-GLYPH} ${-GLYPH}L0 0L${-GLYPH} ${GLYPH}ZM${GLYPH} ${-GLYPH}L0 0L${GLYPH} ${GLYPH}Z`
    ) ?? Skia.Path.Make()
  return { button, applied, ring, glyph, overlap, bowtie }
}

export const drawTransitions = (
  canvas: SkCanvas,
  input: {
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
  input.clips.forEach((clip, index) => {
    if (index === input.clips.length - 1) return
    const left = input.edgePx(index + 1, 'start')
    const right = input.edgePx(index, 'end') + CLIP_GAP
    if (right < 0 || left > input.width) return
    if (right - left > CLIP_GAP)
      canvas.drawRect(
        Skia.XYWHRect(left, TRACK_TOP, right - left, TRACK_HEIGHT),
        paints.overlap
      )
    if (!showsCut(input.clips, index, input.selectedIndex)) return
    const centerX = (left + right) / 2
    const box = Skia.RRectXY(
      Skia.XYWHRect(
        centerX - TRANSITION_BUTTON / 2,
        centerY - TRANSITION_BUTTON / 2,
        TRANSITION_BUTTON,
        TRANSITION_BUTTON
      ),
      BUTTON_RADIUS,
      BUTTON_RADIUS
    )
    canvas.drawRRect(
      box,
      clip.transitionUs > 0 ? paints.applied : paints.button
    )
    if (index === input.selectedCutIndex) canvas.drawRRect(box, paints.ring)
    canvas.save()
    canvas.translate(centerX, centerY)
    canvas.drawPath(paints.bowtie, paints.glyph)
    canvas.restore()
  })
}
