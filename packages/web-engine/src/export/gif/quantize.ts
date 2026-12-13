const BINS = 32768

export const packColor = (r: number, g: number, b: number) =>
  ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3)

export const histogramOf = () => new Uint32Array(BINS)

export const quantizeFrame = (
  rgba: Uint8Array | Uint8ClampedArray,
  histogram: Uint32Array
) => {
  const packed = new Uint16Array(rgba.length / 4)
  for (let i = 0, at = 0; i < packed.length; i++, at += 4) {
    const color = packColor(rgba[at]!, rgba[at + 1]!, rgba[at + 2]!)
    packed[i] = color
    histogram[color]!++
  }
  return packed
}

const channel = (color: number, shift: number) => {
  const value = (color >> shift) & 31
  return (value << 3) | (value >> 2)
}

export const colorOf = (color: number) =>
  [channel(color, 10), channel(color, 5), channel(color, 0)] as const

type Box = { colors: number[]; count: number }

export function buildPalette(histogram: Uint32Array, size: number) {
  const used: number[] = []
  histogram.forEach((count, color) => {
    if (count > 0) used.push(color)
  })
  if (used.length <= size) return used.map(colorOf)
  const boxes: Box[] = [
    { colors: used, count: used.reduce((sum, c) => sum + histogram[c]!, 0) },
  ]
  while (boxes.length < size) {
    const [index, box] = splittable(boxes)
    if (!box) break
    boxes.splice(index, 1, ...split(box, histogram))
  }
  return boxes.map((box) => average(box, histogram))
}

const splittable = (boxes: readonly Box[]): [number, Box | undefined] => {
  let best = -1
  boxes.forEach((box, index) => {
    if (box.colors.length < 2) return
    if (best === -1 || box.count > boxes[best]!.count) best = index
  })
  return [best, boxes[best]]
}

const SHIFTS = [10, 5, 0] as const

const split = (box: Box, histogram: Uint32Array): [Box, Box] => {
  const shift = widestChannel(box.colors)
  const sorted = [...box.colors].sort(
    (a, b) => ((a >> shift) & 31) - ((b >> shift) & 31)
  )
  let seen = 0
  let cut = 1
  for (let i = 0; i < sorted.length - 1; i++) {
    seen += histogram[sorted[i]!]!
    cut = i + 1
    if (seen * 2 >= box.count) break
  }
  const low = sorted.slice(0, cut)
  const high = sorted.slice(cut)
  const lowCount = low.reduce((sum, c) => sum + histogram[c]!, 0)
  return [
    { colors: low, count: lowCount },
    { colors: high, count: box.count - lowCount },
  ]
}

const widestChannel = (colors: readonly number[]) => {
  const spans = SHIFTS.map((shift) => {
    let min = 31
    let max = 0
    for (const color of colors) {
      const value = (color >> shift) & 31
      if (value < min) min = value
      if (value > max) max = value
    }
    return (max - min) * WEIGHTS[shift]!
  })
  return SHIFTS[spans.indexOf(Math.max(...spans))]!
}

const WEIGHTS: Record<number, number> = { 10: 2, 5: 4, 0: 3 }

const average = (box: Box, histogram: Uint32Array) => {
  let r = 0
  let g = 0
  let b = 0
  for (const color of box.colors) {
    const weight = histogram[color]!
    const [cr, cg, cb] = colorOf(color)
    r += cr * weight
    g += cg * weight
    b += cb * weight
  }
  return [
    Math.round(r / box.count),
    Math.round(g / box.count),
    Math.round(b / box.count),
  ] as const
}

export function paletteLookup(
  histogram: Uint32Array,
  palette: readonly (readonly [number, number, number])[]
) {
  const lookup = new Uint8Array(BINS)
  histogram.forEach((count, color) => {
    if (count === 0) return
    const [r, g, b] = colorOf(color)
    let best = 0
    let bestDistance = Infinity
    palette.forEach(([pr, pg, pb], index) => {
      const distance = 2 * (r - pr) ** 2 + 4 * (g - pg) ** 2 + 3 * (b - pb) ** 2
      if (distance < bestDistance) {
        bestDistance = distance
        best = index
      }
    })
    lookup[color] = best
  })
  return lookup
}
