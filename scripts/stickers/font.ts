import type { Contour } from './raster.ts'

type Font = { glyph: (char: string) => Glyph }

type Glyph = { advance: number; contours: Contour[] }

export const parseFont = (buffer: ArrayBuffer): Font => {
  const view = new DataView(buffer)
  const tables = new Map<string, number>()
  for (let index = 0; index < view.getUint16(4); index++) {
    const record = 12 + index * 16
    const tag = String.fromCharCode(
      ...[0, 1, 2, 3].map((byte) => view.getUint8(record + byte))
    )
    tables.set(tag, view.getUint32(record + 8))
  }
  const table = (tag: string) => {
    const offset = tables.get(tag)
    if (offset === undefined) throw new Error(`The font has no ${tag} table`)
    return offset
  }
  const head = table('head')
  const longLoca = view.getInt16(head + 50) === 1
  const metrics = view.getUint16(table('hhea') + 34)
  const hmtx = table('hmtx')
  const loca = table('loca')
  const glyf = table('glyf')
  const glyphIndex = cmapLookup(view, table('cmap'))
  const locate = (id: number) =>
    longLoca ? view.getUint32(loca + id * 4) : view.getUint16(loca + id * 2) * 2
  return {
    glyph: (char) => {
      const id = glyphIndex(char.codePointAt(0) ?? 0)
      const advance = view.getUint16(hmtx + 4 * Math.min(id, metrics - 1))
      const start = locate(id)
      if (start === locate(id + 1)) return { advance, contours: [] }
      return { advance, contours: outline(view, glyf + start) }
    },
  }
}

const cmapLookup = (view: DataView, cmap: number) => {
  const subtables = Array.from(
    { length: view.getUint16(cmap + 2) },
    (_, i) => ({
      platform: view.getUint16(cmap + 4 + i * 8),
      encoding: view.getUint16(cmap + 6 + i * 8),
      offset: cmap + view.getUint32(cmap + 8 + i * 8),
    })
  )
  const unicode = subtables.find(
    (subtable) =>
      view.getUint16(subtable.offset) === 4 &&
      (subtable.platform === 0 ||
        (subtable.platform === 3 && subtable.encoding === 1))
  )
  if (!unicode) throw new Error('The font has no format 4 cmap')
  const base = unicode.offset
  const segments = view.getUint16(base + 6) / 2
  const ends = base + 14
  const starts = ends + segments * 2 + 2
  const deltas = starts + segments * 2
  const ranges = deltas + segments * 2
  return (code: number) => {
    for (let i = 0; i < segments; i++) {
      if (code > view.getUint16(ends + i * 2)) continue
      const start = view.getUint16(starts + i * 2)
      if (code < start) return 0
      const delta = view.getUint16(deltas + i * 2)
      const range = view.getUint16(ranges + i * 2)
      if (range === 0) return (code + delta) & 0xffff
      const id = view.getUint16(ranges + i * 2 + range + (code - start) * 2)
      return id === 0 ? 0 : (id + delta) & 0xffff
    }
    return 0
  }
}

const outline = (view: DataView, offset: number): Contour[] => {
  const contourCount = view.getInt16(offset)
  if (contourCount < 0) throw new Error('Composite glyphs are not supported')
  const ends = Array.from({ length: contourCount }, (_, i) =>
    view.getUint16(offset + 10 + i * 2)
  )
  const pointCount = (ends.at(-1) ?? -1) + 1
  let cursor = offset + 10 + contourCount * 2
  cursor += 2 + view.getUint16(cursor)
  const flags: number[] = []
  while (flags.length < pointCount) {
    const flag = view.getUint8(cursor++)
    flags.push(flag)
    if (flag & 8) {
      const repeat = view.getUint8(cursor++)
      for (let r = 0; r < repeat; r++) flags.push(flag)
    }
  }
  const readAxis = (shortBit: number, sameBit: number) => {
    let value = 0
    return flags.map((flag) => {
      if (flag & shortBit) {
        const delta = view.getUint8(cursor++)
        value += flag & sameBit ? delta : -delta
      } else if (!(flag & sameBit)) {
        value += view.getInt16(cursor)
        cursor += 2
      }
      return value
    })
  }
  const xs = readAxis(2, 16)
  const ys = readAxis(4, 32)
  return ends.map((end, index) => {
    const first = index === 0 ? 0 : ends[index - 1] + 1
    const points = Array.from({ length: end - first + 1 }, (_, i) => ({
      x: xs[first + i],
      y: ys[first + i],
      on: (flags[first + i] & 1) === 1,
    }))
    return flatten(points)
  })
}

type FontPoint = { x: number; y: number; on: boolean }

const flatten = (points: FontPoint[]): Contour => {
  const expanded = points.flatMap((point, i) => {
    const next = points[(i + 1) % points.length]
    return !point.on && !next.on
      ? [
          point,
          { x: (point.x + next.x) / 2, y: (point.y + next.y) / 2, on: true },
        ]
      : [point]
  })
  const startIndex = expanded.findIndex((point) => point.on)
  const ordered = [
    ...expanded.slice(startIndex),
    ...expanded.slice(0, startIndex),
  ]
  const contour: Contour = []
  ordered.forEach((point, i) => {
    if (!point.on) return
    contour.push([point.x, point.y])
    const control = ordered[(i + 1) % ordered.length]
    if (control.on) return
    const to = ordered[(i + 2) % ordered.length]
    for (let step = 1; step < 8; step++) {
      const t = step / 8
      contour.push([
        (1 - t) ** 2 * point.x + 2 * (1 - t) * t * control.x + t * t * to.x,
        (1 - t) ** 2 * point.y + 2 * (1 - t) * t * control.y + t * t * to.y,
      ])
    }
  })
  return contour
}

export const textContours = (
  font: Font,
  text: string,
  centerX: number,
  baseline: number,
  capHeight: number,
  tracking = 0
): Contour[] => {
  const capUnits = Math.max(
    ...font.glyph('H').contours.flatMap((contour) => contour.map(([, y]) => y))
  )
  const scale = capHeight / capUnits
  const glyphs = text.split('').map((char) => font.glyph(char))
  const width =
    glyphs.reduce((sum, glyph) => sum + glyph.advance * scale, 0) +
    tracking * (glyphs.length - 1)
  let penX = centerX - width / 2
  return glyphs.flatMap((glyph) => {
    const originX = penX
    penX += glyph.advance * scale + tracking
    return glyph.contours.map((contour) =>
      contour.map(([x, y]): [number, number] => [
        originX + x * scale,
        baseline - y * scale,
      ])
    )
  })
}
