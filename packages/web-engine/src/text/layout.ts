import { type EngineText, revealWordEnds, textRuns } from '@trimo/core'
import { effectMargin } from './effects.ts'

export type Metrics = { width: number; ascent: number; descent: number }
export type Measure = (text: string, family: string, size: number) => Metrics

export type Piece = {
  text: string
  start: number
  x: number
  family: string
  size: number
  color: string
  width: number
  ascent: number
  descent: number
}

export type Line = {
  pieces: Piece[]
  top: number
  baseline: number
  bottom: number
  left: number
  width: number
}

export type Reveal = {
  count: number
  lineOf: Uint16Array
  rights: Float32Array
  tops: Float32Array
  bottoms: Float32Array
  wordEnds: Uint16Array
  firstLeft: number
  cursorTops: Float32Array
  cursorBottoms: Float32Array
}

export type TextLayout = {
  width: number
  height: number
  originX: number
  originY: number
  fontSize: number
  strokeWidth: number
  shadowRadius: number
  shadowDy: number
  margin: number
  lines: Line[]
  reveal: Reveal | null
}

type Item =
  | { kind: 'break' }
  | { kind: 'space' | 'word'; pieces: Piece[]; width: number }

const WRAP_FRACTION = 0.9
const TOKEN = /\n|[ \t\v\f\r]+|[^ \t\n\v\f\r]+/g
const SPACE = /^[ \t\v\f\r]/

export const layoutText = (
  text: EngineText,
  maxSize: number,
  frameWidth: number,
  frameHeight: number,
  measure: Measure,
  familyOf: (font: string) => string,
  typewriter: boolean
): TextLayout => {
  const baseSize = maxSize * frameHeight
  const maxWidth = frameWidth * WRAP_FRACTION
  const measured = items(text, baseSize, measure, familyOf)
  const widest = widestWord(measured)
  const fontSize = widest > maxWidth ? (baseSize * maxWidth) / widest : baseSize
  const placed =
    fontSize === baseSize ? measured : items(text, fontSize, measure, familyOf)
  const wrapWidth = Math.max(
    1,
    Math.ceil(Math.max(maxWidth, widestWord(placed)))
  )
  const base = measure('', familyOf(text.font), fontSize)
  const lines = alignLines(
    breakLines(placed, wrapWidth, base),
    text.align,
    wrapWidth
  )
  const contentLeft = Math.min(...lines.map((line) => line.left))
  const contentWidth =
    Math.max(...lines.map((line) => line.left + line.width)) - contentLeft
  const strokeWidth = (text.stroke?.width ?? 0) * fontSize
  const shadowRadius = text.shadow ? fontSize * 0.08 : 0
  const shadowDy = text.shadow ? fontSize * 0.04 : 0
  const bleed = strokeWidth / 2 + shadowRadius
  const margin = fontSize * effectMargin(text)
  const paddingX = fontSize * 0.4 + bleed + margin
  const paddingY = fontSize * 0.2 + bleed + margin
  const layoutHeight = lines.at(-1)!.bottom
  const width = Math.max(1, Math.ceil(contentWidth + paddingX * 2))
  const height = Math.max(1, Math.ceil(layoutHeight + paddingY * 2 + shadowDy))
  const originX = paddingX - contentLeft
  return {
    width,
    height,
    originX,
    originY: paddingY,
    fontSize,
    strokeWidth,
    shadowRadius,
    shadowDy,
    margin,
    lines,
    reveal: typewriter
      ? revealOf(text.text, lines, measure, originX, paddingY, height)
      : null,
  }
}

export const textBoxes = (layout: TextLayout, perLine: boolean) => {
  if (!perLine)
    return [
      {
        x: layout.margin,
        y: layout.margin,
        width: layout.width - layout.margin * 2,
        height: layout.height - layout.margin * 2,
      },
    ]
  const paddingX = layout.fontSize * 0.4
  const paddingY = layout.fontSize * 0.1
  return layout.lines
    .filter((line) => line.width > 0)
    .map((line) => ({
      x: layout.originX + line.left - paddingX,
      y: layout.originY + line.top - paddingY,
      width: line.width + paddingX * 2,
      height: line.bottom - line.top + paddingY * 2,
    }))
}

const items = (
  text: EngineText,
  fontSize: number,
  measure: Measure,
  familyOf: (font: string) => string
) =>
  textRuns(text.text, text.spans)
    .flatMap((run) =>
      [...run.text.matchAll(TOKEN)].map((match) => {
        const family = familyOf(run.style.font ?? text.font)
        const size = fontSize * (run.style.sizeScale ?? 1)
        const metrics = measure(match[0] === '\n' ? '' : match[0], family, size)
        const piece = {
          text: match[0],
          start: run.start + match.index,
          x: 0,
          family,
          size,
          color: run.style.color ?? text.color,
          width: metrics.width,
          ascent: metrics.ascent,
          descent: metrics.descent,
        }
        const kind =
          match[0] === '\n' ? 'break' : SPACE.test(match[0]) ? 'space' : 'word'
        return { kind, piece }
      })
    )
    .reduce<Item[]>((all, token) => {
      if (token.kind === 'break') {
        all.push({ kind: 'break' })
        return all
      }
      const last = all.at(-1)
      if (last?.kind === 'word' && token.kind === 'word') {
        last.pieces.push(token.piece)
        last.width += token.piece.width
        return all
      }
      all.push({
        kind: token.kind === 'word' ? 'word' : 'space',
        pieces: [token.piece],
        width: token.piece.width,
      })
      return all
    }, [])

const widestWord = (all: readonly Item[]) =>
  all.reduce(
    (widest, item) =>
      item.kind === 'word' ? Math.max(widest, item.width) : widest,
    0
  )

type Draft = { pieces: Piece[]; width: number; trailing: number; words: number }

const breakLines = (all: readonly Item[], wrapWidth: number, base: Metrics) => {
  const drafts: Draft[] = [{ pieces: [], width: 0, trailing: 0, words: 0 }]
  all.forEach((item) => {
    const line = drafts.at(-1)!
    if (item.kind === 'break') {
      drafts.push({ pieces: [], width: 0, trailing: 0, words: 0 })
      return
    }
    if (item.kind === 'space') {
      line.pieces.push(...item.pieces)
      line.trailing += item.width
      return
    }
    if (line.words > 0 && line.width + line.trailing + item.width > wrapWidth) {
      drafts.push({
        pieces: [...item.pieces],
        width: item.width,
        trailing: 0,
        words: 1,
      })
      return
    }
    line.pieces.push(...item.pieces)
    line.width += line.trailing + item.width
    line.trailing = 0
    line.words += 1
  })
  return drafts.reduce<Line[]>((lines, draft) => {
    const metrics = draft.pieces.length === 0 ? [base] : draft.pieces
    const ascent = Math.max(...metrics.map((piece) => piece.ascent))
    const descent = Math.max(...metrics.map((piece) => piece.descent))
    const top = lines.at(-1)?.bottom ?? 0
    draft.pieces.reduce((x, piece) => {
      piece.x = x
      return x + piece.width
    }, 0)
    lines.push({
      pieces: draft.pieces,
      top,
      baseline: top + ascent,
      bottom: top + ascent + descent,
      left: 0,
      width: draft.width,
    })
    return lines
  }, [])
}

const alignLines = (
  lines: Line[],
  align: EngineText['align'],
  wrapWidth: number
) =>
  lines.map((line) => ({
    ...line,
    left:
      align === 'left'
        ? 0
        : align === 'right'
          ? wrapWidth - line.width
          : (wrapWidth - line.width) / 2,
  }))

const revealOf = (
  content: string,
  lines: readonly Line[],
  measure: Measure,
  originX: number,
  originY: number,
  height: number
): Reveal => {
  const characters = lines.flatMap((line, index) => {
    const lineRight = originX + line.left + line.width
    const offsets = line.pieces.flatMap((piece) =>
      Array.from(
        { length: piece.text.length },
        (_, at) =>
          originX +
          line.left +
          piece.x +
          measure(piece.text.slice(0, at + 1), piece.family, piece.size).width
      )
    )
    return offsets.map((right, at) => ({
      line: index,
      right: at === offsets.length - 1 ? lineRight : Math.min(right, lineRight),
    }))
  })
  const last = lines.length - 1
  return {
    count: characters.length,
    lineOf: Uint16Array.from(characters, (character) => character.line),
    rights: Float32Array.from(characters, (character) => character.right),
    tops: Float32Array.from(lines, (line, index) =>
      index === 0 ? 0 : originY + line.top
    ),
    bottoms: Float32Array.from(lines, (line, index) =>
      index === last ? height : originY + line.bottom
    ),
    wordEnds: Uint16Array.from(revealWordEnds(content)),
    firstLeft: originX + lines[0]!.left,
    cursorTops: Float32Array.from(lines, (line) => originY + line.top),
    cursorBottoms: Float32Array.from(lines, (line) => originY + line.bottom),
  }
}
