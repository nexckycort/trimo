import type { Mask } from './look-schema.ts'
import { type EngineMask, engineMask } from './mask.ts'

type Size = { width: number; height: number }

export const maskCoverage = (
  mask: EngineMask,
  size: Size,
  x: number,
  y: number
) => {
  const u = (x + 0.5) / size.width
  const v = (y + 0.5) / size.height
  const row = (values: EngineMask['toMaskX']) =>
    values[0] * u + values[1] * v + values[2]
  const pixel = Math.hypot(mask.toMaskX[0], mask.toMaskY[0]) / size.width
  const inside =
    1 -
    smoothstep(
      -Math.max(mask.inner, pixel),
      Math.max(mask.outer, pixel),
      shapeDistance(mask, row(mask.toMaskX), row(mask.toMaskY))
    )
  return mask.invert ? 1 - inside : inside
}

export const legacyCoverage = (
  mask: Mask,
  size: Size,
  x: number,
  y: number
) => {
  const side = Math.min(size.width, size.height)
  const qx = (x + 0.5 - size.width / 2) / side
  const qy = (size.height / 2 - y - 0.5) / side
  const edge = Math.max(mask.feather * 0.25, 1 / side)
  const extent = {
    extentX: (0.4 * size.width) / side,
    extentY: (0.4 * size.height) / side,
  }
  const inside =
    1 -
    smoothstep(
      -edge,
      edge,
      shapeDistance({ shape: mask.shape, ...extent }, qx, qy)
    )
  return mask.invert ? 1 - inside : inside
}

const SIZE = { width: 40, height: 64 }

const CASES: Record<string, Mask> = {
  circle: { shape: 'circle', feather: 0.4, invert: false },
  'inverted rectangle': { shape: 'rect', feather: 0.3, invert: true },
  heart: { shape: 'heart', feather: 0.5, invert: false },
  star: { shape: 'star', feather: 0.5, invert: false },
  'moved ellipse': {
    shape: 'circle',
    feather: 0.6,
    invert: false,
    x: 0.4,
    y: 0.6,
    width: 0.5,
    height: 1.4,
    rotation: 25,
  },
  'turned rectangle': {
    shape: 'rect',
    feather: 0.5,
    invert: false,
    width: 0.8,
    height: 0.4,
    rotation: -30,
  },
  'horizontal line': { shape: 'linear', feather: 1, invert: false, y: 0.6 },
  'turned line': {
    shape: 'linear',
    feather: 0.5,
    invert: false,
    rotation: 60,
  },
  band: {
    shape: 'mirror',
    feather: 0.7,
    invert: false,
    height: 0.6,
    rotation: 35,
  },
}

export const maskFixture = () =>
  Object.entries(CASES).map(([name, shape]) => {
    const mask = engineMask(shape, SIZE)
    return {
      name,
      ...SIZE,
      mask,
      samples: Array.from({ length: 8 }, (_row, row) =>
        Array.from({ length: 5 }, (_column, column) => {
          const x = column * 8 + 4
          const y = row * 8 + 4
          return {
            x,
            y,
            kept: Number(maskCoverage(mask, SIZE, x, y).toFixed(5)),
          }
        })
      ).flat(),
    }
  })

const shapeDistance = (
  mask: Pick<EngineMask, 'shape' | 'extentX' | 'extentY'>,
  x: number,
  y: number
) => {
  if (mask.shape === 'circle') return Math.hypot(x, y) - 0.5
  if (mask.shape === 'linear') return -y
  if (mask.shape === 'mirror') return Math.abs(y) - mask.extentY
  if (mask.shape === 'heart') return heart(x, y)
  if (mask.shape === 'star') return star(x, y)
  const dx = Math.abs(x) - mask.extentX
  const dy = Math.abs(y) - mask.extentY
  return (
    Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) + Math.min(Math.max(dx, dy), 0)
  )
}

const heart = (qx: number, qy: number) => {
  const x = Math.abs(qx) * 1.25
  const y = qy * 1.25 + 0.6
  if (x + y > 1) return (Math.hypot(x - 0.25, y - 0.75) - 0.353553) / 1.25
  const edge = 0.5 * Math.max(x + y, 0)
  return (
    (Math.min(Math.hypot(x, y - 1), Math.hypot(x - edge, y - edge)) *
      Math.sign(x - y)) /
    1.25
  )
}

const star = (qx: number, qy: number) => {
  const k = [0.809017, -0.587785] as const
  const right = 2 * Math.max(k[0] * Math.abs(qx) + k[1] * qy, 0)
  const x = Math.abs(qx) - right * k[0]
  const y = qy - right * k[1]
  const left = 2 * Math.max(-k[0] * x + k[1] * y, 0)
  const px = Math.abs(x + left * k[0])
  const py = y - left * k[1] - 0.5
  const edgeX = 0.45 * -k[1]
  const edgeY = 0.45 * k[0] - 1
  const along = Math.min(
    0.5,
    Math.max(0, (px * edgeX + py * edgeY) / (edgeX * edgeX + edgeY * edgeY))
  )
  return (
    Math.hypot(px - edgeX * along, py - edgeY * along) *
    Math.sign(py * edgeX - px * edgeY)
  )
}

const smoothstep = (low: number, high: number, value: number) => {
  const t = Math.min(1, Math.max(0, (value - low) / (high - low)))
  return t * t * (3 - 2 * t)
}
