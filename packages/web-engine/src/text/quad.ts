import { type TextRevealCut, writeRevealCut } from '@trimo/core'
import { CURSOR_WIDTH, WAVE_HEIGHT, WAVE_LENGTH } from './effects.ts'
import type { Reveal } from './layout.ts'
import type { TextQuad, TextTexture } from './pass.ts'
import type { Placement } from './placement.ts'

export type Raster = {
  base: string
  texture: TextTexture
  reveal: Reveal | null
  fontSize: number
  color: readonly [number, number, number]
  usedAt: number
}

export const createQuad = (raster: Raster): TextQuad => ({
  texture: raster.texture,
  color: raster.color,
  centerX: 0,
  centerY: 0,
  scale: 1,
  rotation: 0,
  opacity: 1,
  revealTop: 1,
  revealBottom: 1,
  revealRight: 1,
  revealNext: 1,
  nextOpacity: 0,
  glow: 0,
  waveHeight: 0,
  wavePhase: 0,
  waveTurns: 0,
  cursorLeft: 0,
  cursorTop: 0,
  cursorRight: 0,
  cursorBottom: 0,
})

export const fillQuad = (
  quad: TextQuad,
  raster: Raster,
  placement: Placement,
  rotation: number,
  cut: TextRevealCut
) => {
  const texture = raster.texture
  quad.texture = texture
  quad.color = raster.color
  quad.centerX = placement.x
  quad.centerY = placement.y
  quad.scale = placement.scale
  quad.rotation = rotation + placement.rotation
  quad.opacity = Math.min(1, Math.max(0, placement.opacity))
  quad.glow = placement.glow
  quad.waveHeight =
    (placement.wave * WAVE_HEIGHT * raster.fontSize) / texture.height
  quad.wavePhase = placement.wavePhase % (2 * Math.PI)
  quad.waveTurns =
    (2 * Math.PI * texture.width) / (WAVE_LENGTH * raster.fontSize)
  const reveal = raster.reveal
  if (reveal) {
    writeRevealCut(
      cut,
      placement.revealFraction,
      placement.revealBy,
      reveal.count,
      reveal.wordEnds
    )
    fillReveal(quad, reveal, cut)
    fillCursor(quad, raster, reveal, placement.cursor ? cut.shown : -1)
    return
  }
  quad.revealTop = 1
  quad.revealBottom = 1
  quad.revealRight = 1
  quad.revealNext = 1
  quad.cursorRight = 0
  quad.cursorBottom = 0
}

const fillReveal = (quad: TextQuad, reveal: Reveal, cut: TextRevealCut) => {
  quad.nextOpacity = cut.nextOpacity
  const last = Math.max(cut.shown, cut.next) - 1
  if (cut.shown >= reveal.count) {
    quad.revealTop = 1
    quad.revealBottom = 1
    quad.revealRight = 1
    quad.revealNext = 1
    return
  }
  if (last < 0) {
    quad.revealTop = 0
    quad.revealBottom = 0
    quad.revealRight = 0
    quad.revealNext = 0
    return
  }
  const { width, height } = quad.texture
  const line = reveal.lineOf[last]!
  quad.revealTop = reveal.tops[line]! / height
  quad.revealBottom = reveal.bottoms[line]! / height
  quad.revealRight =
    cut.shown > 0 && reveal.lineOf[cut.shown - 1] === line
      ? reveal.rights[cut.shown - 1]! / width
      : 0
  quad.revealNext =
    cut.next > cut.shown ? reveal.rights[last]! / width : quad.revealRight
}

const fillCursor = (
  quad: TextQuad,
  raster: Raster,
  reveal: Reveal,
  shown: number
) => {
  if (shown < 0) {
    quad.cursorRight = 0
    quad.cursorBottom = 0
    return
  }
  const { width, height } = raster.texture
  const line = shown > 0 ? reveal.lineOf[shown - 1]! : 0
  const left = shown > 0 ? reveal.rights[shown - 1]! : reveal.firstLeft
  quad.cursorLeft = left / width
  quad.cursorRight =
    (left + Math.max(2, raster.fontSize * CURSOR_WIDTH)) / width
  quad.cursorTop = reveal.cursorTops[line]! / height
  quad.cursorBottom = reveal.cursorBottoms[line]! / height
}
