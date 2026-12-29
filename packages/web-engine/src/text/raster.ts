import { DEFAULT_TEXT_BOX, type EngineText } from '@trimo/core'
import { haloColor } from './effects.ts'
import { type Measure, textBoxes, type TextLayout } from './layout.ts'

const BOX_COLOR = 'rgba(0, 0, 0, 0.55)'
const SHADOW_COLOR = `rgba(0, 0, 0, ${160 / 255})`

export type TextCanvas = OffscreenCanvasRenderingContext2D

export const createTextCanvas = (): TextCanvas => {
  const context = new OffscreenCanvas(1, 1).getContext('2d', {
    willReadFrequently: true,
  })
  if (!context) throw new Error('Canvas 2D is unavailable')
  return context
}

export const canvasMeasure = (context: TextCanvas): Measure => {
  let current = ''
  return (text, family, size) => {
    const font = `${size}px ${family}`
    if (current !== font) context.font = font
    current = font
    const metrics = context.measureText(text)
    return {
      width: metrics.width,
      ascent: metrics.fontBoundingBoxAscent,
      descent: metrics.fontBoundingBoxDescent,
    }
  }
}

export const rasterize = (
  context: TextCanvas,
  text: EngineText,
  layout: TextLayout
) => {
  const canvas = context.canvas
  canvas.width = layout.width
  canvas.height = layout.height
  if (text.background) {
    const radius = (text.box ?? DEFAULT_TEXT_BOX).radius * layout.fontSize
    context.fillStyle = text.box?.color ?? BOX_COLOR
    context.beginPath()
    textBoxes(layout, text.box?.lines ?? false).forEach((box) => {
      const r = Math.min(radius, box.width / 2, box.height / 2)
      context.roundRect(box.x, box.y, box.width, box.height, r)
      if (text.box?.tail && !text.box.lines) {
        const x = box.x + box.width
        const y = box.y + box.height
        context.moveTo(x - r, y - r)
        context.lineTo(x - r * 0.12, y - r)
        context.quadraticCurveTo(x - r * 0.16, y - r * 0.25, x, y)
        context.quadraticCurveTo(x - r * 0.65, y, x - r, y - r * 0.35)
        context.closePath()
      }
    })
    context.fill()
  }
  context.translate(layout.originX, layout.originY)
  context.textBaseline = 'alphabetic'
  context.textAlign = 'left'
  if (text.shadow) {
    context.shadowColor = SHADOW_COLOR
    context.shadowBlur = 2 * (0.57735 * layout.shadowRadius + 0.5)
    context.shadowOffsetY = layout.shadowDy
  }
  if (text.stroke) {
    context.lineJoin = 'round'
    context.lineWidth = layout.strokeWidth
    context.strokeStyle = text.stroke.color
    drawPieces(context, layout, (piece, x, y) =>
      context.strokeText(piece, x, y)
    )
    context.shadowColor = 'transparent'
  }
  drawPieces(context, layout, (piece, x, y, color) => {
    context.fillStyle = color
    context.fillText(piece, x, y)
  })
  return canvas
}

export const rasterizeGlyphs = (
  context: TextCanvas,
  text: EngineText,
  layout: TextLayout
) => {
  const canvas = context.canvas
  canvas.width = layout.width
  canvas.height = layout.height
  context.translate(layout.originX, layout.originY)
  context.textBaseline = 'alphabetic'
  context.textAlign = 'left'
  context.fillStyle = haloColor(text.color)
  drawPieces(context, layout, (piece, x, y) => context.fillText(piece, x, y))
  return canvas
}

export const blurred = (
  context: TextCanvas,
  source: OffscreenCanvas,
  sigma: number
) => {
  const canvas = context.canvas
  canvas.width = source.width
  canvas.height = source.height
  context.filter = `blur(${sigma}px)`
  context.drawImage(source, 0, 0)
  return canvas
}

const drawPieces = (
  context: TextCanvas,
  layout: TextLayout,
  draw: (text: string, x: number, y: number, color: string) => void
) =>
  layout.lines.forEach((line) =>
    line.pieces.forEach((piece) => {
      if (piece.text.trim() === '') return
      context.font = `${piece.size}px ${piece.family}`
      draw(piece.text, line.left + piece.x, line.baseline, piece.color)
    })
  )
