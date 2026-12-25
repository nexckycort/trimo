import type { Glyph, Outline } from './outline.ts'

export type FontGlyph = { code: number; advance: number; glyph: Glyph }

export type FontNames = { family: string; postScript: string; notice: string }

const UNITS = 2000
const ASCENT = 1600
const DESCENT = 400
const CHECKSUM_MAGIC = 0xb1b0afba

const u16 = (...values: number[]) =>
  values.flatMap((value) => [(value >> 8) & 255, value & 255])
const u32 = (...values: number[]) =>
  values.flatMap((value) => [
    (value >>> 24) & 255,
    (value >>> 16) & 255,
    (value >>> 8) & 255,
    value & 255,
  ])
const padded = (bytes: readonly number[]) => [
  ...bytes,
  ...Array.from({ length: (4 - (bytes.length % 4)) % 4 }, () => 0),
]

type Contour = { x: number; y: number; curve: boolean }[]

const contour = (outline: Outline, solid: boolean): Contour => {
  const points = outline.map((point) => ({
    x: Math.round(point.x * UNITS),
    y: Math.round(ASCENT - point.y * UNITS),
    curve: point.curve,
  }))
  const area = points.reduce((sum, point, index) => {
    const next = points[(index + 1) % points.length]!
    return sum + point.x * next.y - next.x * point.y
  }, 0)
  return area < 0 === solid ? points : [...points].reverse()
}

const glyphContours = (glyph: Glyph) => [
  ...glyph.solid.map((outline) => contour(outline, true)),
  ...(glyph.holes ?? []).map((outline) => contour(outline, false)),
]

const boundsOf = (points: Contour) => {
  const xs = points.map((point) => point.x)
  const ys = points.map((point) => point.y)
  return {
    xMin: Math.min(...xs),
    yMin: Math.min(...ys),
    xMax: Math.max(...xs),
    yMax: Math.max(...ys),
  }
}

const OVERLAPS = 0x40

const glyf = (contours: readonly Contour[]) => {
  const points = contours.flat()
  const box = boundsOf(points)
  const deltas = (axis: 'x' | 'y') =>
    u16(
      ...points.map(
        (point, index) => point[axis] - (points[index - 1]?.[axis] ?? 0)
      )
    )
  return padded([
    ...u16(contours.length, box.xMin, box.yMin, box.xMax, box.yMax),
    ...u16(
      ...contours.map(
        (_, index) =>
          contours.slice(0, index + 1).reduce((sum, c) => sum + c.length, 0) - 1
      )
    ),
    ...u16(0),
    ...points.map(
      (point, index) => (point.curve ? 0 : 1) | (index === 0 ? OVERLAPS : 0)
    ),
    ...deltas('x'),
    ...deltas('y'),
  ])
}

const nameTable = (names: FontNames) => {
  const entries: [number, string][] = [
    [0, names.notice],
    [1, names.family],
    [2, 'Regular'],
    [3, names.postScript],
    [4, names.family],
    [5, 'Version 1.0'],
    [6, names.postScript],
  ]
  const strings = entries.map(([, text]) =>
    u16(...Array.from(text, (letter) => letter.charCodeAt(0)))
  )
  return [
    ...u16(0, entries.length, 6 + entries.length * 12),
    ...entries.flatMap(([id], index) =>
      u16(
        3,
        1,
        0x409,
        id,
        strings[index]!.length,
        strings.slice(0, index).flat().length
      )
    ),
    ...strings.flat(),
  ]
}

const cmapTable = (first: number, count: number) => {
  const last = first + count - 1
  return [
    ...u16(0, 1, 3, 1),
    ...u32(12),
    ...u16(4, 32, 0, 4, 4, 1, 0),
    ...u16(last, 0xffff, 0, first, 0xffff, (1 - first) & 0xffff, 1, 0, 0),
  ]
}

const os2Table = (first: number, last: number, averageWidth: number) => [
  ...u16(4, averageWidth, 400, 5, 0),
  ...u16(1000, 1000, 0, 0, 1000, 1000, 0, 0, 100, 800, 0),
  ...Array.from({ length: 10 }, () => 0),
  ...u32(0, 1 << 28, 0, 0),
  84,
  82,
  77,
  79,
  ...u16(0x40, first, last, ASCENT, -DESCENT, 0, ASCENT, DESCENT),
  ...u32(1, 0),
  ...u16(1000, 1400, 0, 32, 1),
]

export const buildFont = (glyphs: readonly FontGlyph[], names: FontNames) => {
  const first = glyphs[0]!.code
  const outlines = glyphs.map((entry) => glyphContours(entry.glyph))
  const boxes = outlines.map((contours) => boundsOf(contours.flat()))
  const data = outlines.map(glyf)
  const offsets = [
    0,
    ...Array.from({ length: glyphs.length + 1 }, (_, index) =>
      data.slice(0, index).reduce((sum, bytes) => sum + bytes.length, 0)
    ),
  ]
  const advances = [
    UNITS,
    ...glyphs.map((entry) => Math.round(entry.advance * UNITS)),
  ]
  const bearings = [0, ...boxes.map((box) => box.xMin)]
  const all = {
    xMin: Math.min(...boxes.map((box) => box.xMin)),
    yMin: Math.min(...boxes.map((box) => box.yMin)),
    xMax: Math.max(...boxes.map((box) => box.xMax)),
    yMax: Math.max(...boxes.map((box) => box.yMax)),
  }
  const widest = Math.max(...advances)
  const tables: [string, number[]][] = [
    ['OS/2', os2Table(first, first + glyphs.length - 1, UNITS)],
    ['cmap', cmapTable(first, glyphs.length)],
    ['glyf', data.flat()],
    [
      'head',
      [
        ...u32(0x00010000, 0x00010000, 0, 0x5f0f3cf5),
        ...u16(0x000b, UNITS),
        ...u32(0, 0, 0, 0),
        ...u16(all.xMin, all.yMin, all.xMax, all.yMax, 0, 8, 2, 1, 0),
      ],
    ],
    [
      'hhea',
      [
        ...u32(0x00010000),
        ...u16(ASCENT, -DESCENT, 0, widest),
        ...u16(
          Math.min(...bearings),
          Math.min(
            ...boxes.map((box, index) => advances[index + 1]! - box.xMax)
          ),
          all.xMax
        ),
        ...u16(1, 0, 0, 0, 0, 0, 0, 0, advances.length),
      ],
    ],
    [
      'hmtx',
      advances.flatMap((advance, index) => u16(advance, bearings[index]!)),
    ],
    ['loca', u32(...offsets)],
    [
      'maxp',
      [
        ...u32(0x00010000),
        ...u16(
          advances.length,
          Math.max(...outlines.map((contours) => contours.flat().length)),
          Math.max(...outlines.map((contours) => contours.length)),
          0,
          0,
          2
        ),
        ...u16(0, 0, 0, 0, 0, 0, 0, 0),
      ],
    ],
    ['name', nameTable(names)],
    ['post', [...u32(0x00030000, 0), ...u16(0, 0), ...u32(0, 0, 0, 0, 0)]],
  ]
  return assemble(tables)
}

const assemble = (tables: readonly [string, number[]][]) => {
  const power = 2 ** Math.floor(Math.log2(tables.length))
  const header = 12 + tables.length * 16
  const bodies = tables.map(([, bytes]) => padded(bytes))
  const starts = bodies.map(
    (_, index) =>
      header +
      bodies.slice(0, index).reduce((sum, body) => sum + body.length, 0)
  )
  const file = Uint8Array.from([
    ...u32(0x00010000),
    ...u16(
      tables.length,
      power * 16,
      Math.log2(power),
      tables.length * 16 - power * 16
    ),
    ...tables.flatMap(([tag, bytes], index) => [
      ...Array.from(tag, (letter) => letter.charCodeAt(0)),
      ...u32(checksum(bodies[index]!), starts[index]!, bytes.length),
    ]),
    ...bodies.flat(),
  ])
  const head = starts[tables.findIndex(([tag]) => tag === 'head')]!
  file.set(u32((CHECKSUM_MAGIC - checksum([...file])) >>> 0), head + 8)
  return file
}

const checksum = (bytes: readonly number[]) => {
  const view = new DataView(Uint8Array.from(bytes).buffer)
  return Array.from({ length: bytes.length / 4 }, (_, index) =>
    view.getUint32(index * 4)
  ).reduce((sum, word) => (sum + word) >>> 0, 0)
}
