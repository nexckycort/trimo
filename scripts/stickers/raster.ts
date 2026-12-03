import { deflateSync } from 'node:zlib'

export type Contour = [number, number][]

export type Color = [number, number, number]

export type Layer = {
  contours: Contour[]
  fill: Color
  outline?: { width: number; color: Color }
}

const SUBROWS = 8

export const circle = (cx: number, cy: number, r: number): Contour =>
  Array.from({ length: 128 }, (_, i) => {
    const a = (i / 128) * Math.PI * 2
    return [cx + r * Math.cos(a), cy + r * Math.sin(a)]
  })

export const star = (
  cx: number,
  cy: number,
  outer: number,
  inner: number,
  points: number,
  rotation = -Math.PI / 2
): Contour =>
  Array.from({ length: points * 2 }, (_, i) => {
    const r = i % 2 === 0 ? outer : inner
    const a = rotation + (i * Math.PI) / points
    return [cx + r * Math.cos(a), cy + r * Math.sin(a)]
  })

export const roundRect = (
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): Contour => {
  const corners: [number, number, number][] = [
    [x + w - r, y + r, -Math.PI / 2],
    [x + w - r, y + h - r, 0],
    [x + r, y + h - r, Math.PI / 2],
    [x + r, y + r, Math.PI],
  ]
  return corners.flatMap(([cx, cy, from]) =>
    Array.from({ length: 17 }, (_, i): [number, number] => {
      const a = from + (i / 16) * (Math.PI / 2)
      return [cx + r * Math.cos(a), cy + r * Math.sin(a)]
    })
  )
}

export const area = (contour: Contour) =>
  contour.reduce((sum, [x0, y0], i) => {
    const [x1, y1] = contour[(i + 1) % contour.length]
    return sum + x0 * y1 - x1 * y0
  }, 0) / 2

export const solid = (contour: Contour): Contour =>
  area(contour) >= 0 ? contour : [...contour].reverse()

export const hole = (contour: Contour): Contour =>
  area(contour) < 0 ? contour : [...contour].reverse()

export const rasterize = (
  contours: Contour[],
  width: number,
  height: number
) => {
  const coverage = new Float32Array(width * height)
  const edges = contours.flatMap((contour) =>
    contour.flatMap(([x0, y0], i) => {
      const [x1, y1] = contour[(i + 1) % contour.length]
      if (y0 === y1) return []
      return [{ x0, y0, x1, y1, dir: y1 > y0 ? 1 : -1 }]
    })
  )
  for (let sub = 0; sub < height * SUBROWS; sub++) {
    const y = (sub + 0.5) / SUBROWS
    const row = Math.floor(sub / SUBROWS)
    const crossings = edges
      .filter((e) => y >= Math.min(e.y0, e.y1) && y < Math.max(e.y0, e.y1))
      .map((e) => ({
        x: e.x0 + ((y - e.y0) * (e.x1 - e.x0)) / (e.y1 - e.y0),
        dir: e.dir,
      }))
      .sort((a, b) => a.x - b.x)
    let winding = 0
    crossings.forEach((crossing, i) => {
      winding += crossing.dir
      const next = crossings[i + 1]
      if (winding !== 0 && next) span(coverage, width, row, crossing.x, next.x)
    })
  }
  return coverage.map((value) => Math.min(1, value))
}

const span = (
  coverage: Float32Array,
  width: number,
  row: number,
  from: number,
  to: number
) => {
  const start = Math.max(0, from)
  const end = Math.min(width, to)
  for (let px = Math.floor(start); px < Math.ceil(end); px++) {
    const overlap = Math.min(end, px + 1) - Math.max(start, px)
    coverage[row * width + px] += overlap / SUBROWS
  }
}

export const dilate = (
  mask: Float32Array,
  width: number,
  height: number,
  radius: number
) => {
  const offsets: [number, number, number][] = []
  const reach = Math.ceil(radius)
  for (let dy = -reach; dy <= reach; dy++)
    for (let dx = -reach; dx <= reach; dx++) {
      const weight = Math.min(1, Math.max(0, radius + 0.5 - Math.hypot(dx, dy)))
      if (weight > 0) offsets.push([dx, dy, weight])
    }
  const out = new Float32Array(width * height)
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      let best = 0
      for (const [dx, dy, weight] of offsets) {
        const sx = x + dx
        const sy = y + dy
        if (sx < 0 || sy < 0 || sx >= width || sy >= height) continue
        best = Math.max(best, mask[sy * width + sx] * weight)
        if (best >= 1) break
      }
      out[y * width + x] = best
    }
  return out
}

export const render = (layers: Layer[], width: number, height: number) => {
  const pixels = new Float32Array(width * height * 4)
  const paint = (mask: Float32Array, color: Color) =>
    mask.forEach((alpha, i) => {
      const keep = 1 - alpha
      pixels[i * 4] = color[0] * alpha + pixels[i * 4] * keep
      pixels[i * 4 + 1] = color[1] * alpha + pixels[i * 4 + 1] * keep
      pixels[i * 4 + 2] = color[2] * alpha + pixels[i * 4 + 2] * keep
      pixels[i * 4 + 3] = alpha + pixels[i * 4 + 3] * keep
    })
  layers.forEach((layer) => {
    const mask = rasterize(layer.contours, width, height)
    if (layer.outline)
      paint(
        dilate(mask, width, height, layer.outline.width),
        layer.outline.color
      )
    paint(mask, layer.fill)
  })
  return encodePng(width, height, pixels)
}

const encodePng = (
  width: number,
  height: number,
  premultiplied: Float32Array
) => {
  const raw = new Uint8Array((width * 4 + 1) * height)
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4
      const alpha = premultiplied[i + 3]
      const o = y * (width * 4 + 1) + 1 + x * 4
      const channel = (value: number) =>
        alpha === 0 ? 0 : Math.round(Math.min(1, value / alpha) * 255)
      raw[o] = channel(premultiplied[i])
      raw[o + 1] = channel(premultiplied[i + 1])
      raw[o + 2] = channel(premultiplied[i + 2])
      raw[o + 3] = Math.round(alpha * 255)
    }
  const header = new Uint8Array(13)
  const view = new DataView(header.buffer)
  view.setUint32(0, width)
  view.setUint32(4, height)
  header.set([8, 6, 0, 0, 0], 8)
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', new Uint8Array()),
  ])
}

const chunk = (type: string, data: Uint8Array) => {
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data])
  const out = Buffer.alloc(body.length + 8)
  out.writeUInt32BE(data.length, 0)
  body.copy(out, 4)
  out.writeUInt32BE(crc32(body), body.length + 4)
  return out
}

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c >>> 0
})

const crc32 = (bytes: Uint8Array) =>
  (bytes.reduce(
    (c, byte) => CRC_TABLE[(c ^ byte) & 0xff] ^ (c >>> 8),
    0xffffffff
  ) ^
    0xffffffff) >>>
  0
