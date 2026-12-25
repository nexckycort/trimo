export type Point = readonly [x: number, y: number]

export type Outline = readonly {
  x: number
  y: number
  curve: boolean
}[]

export type Glyph = { solid: readonly Outline[]; holes?: readonly Outline[] }

const TURN = Math.PI * 2
const ROUND_POINTS = 16

const corner = ([x, y]: Point) => ({ x, y, curve: false })
const control = ([x, y]: Point) => ({ x, y, curve: true })

export const polygon = (points: readonly Point[]): Outline => points.map(corner)

export const polar = (
  [x, y]: Point,
  radius: number,
  degrees: number
): Point => {
  const angle = (degrees * Math.PI) / 180
  return [x + radius * Math.cos(angle), y + radius * Math.sin(angle)]
}

export const ellipse = (center: Point, rx: number, ry = rx): Outline => {
  const reach = 1 / Math.cos(Math.PI / ROUND_POINTS)
  return Array.from({ length: ROUND_POINTS }, (_, index) =>
    control([
      center[0] + rx * reach * Math.cos((index / ROUND_POINTS) * TURN),
      center[1] + ry * reach * Math.sin((index / ROUND_POINTS) * TURN),
    ])
  )
}

export const rounded = (points: readonly Point[], radius: number): Outline =>
  points.flatMap((point, index) => {
    const before = points[(index + points.length - 1) % points.length]!
    const after = points[(index + 1) % points.length]!
    return [
      corner(towards(point, before, radius)),
      control(point),
      corner(towards(point, after, radius)),
    ]
  })

export const rect = (
  x: number,
  y: number,
  width: number,
  height: number,
  radius = 0
): Outline => {
  const corners: Point[] = [
    [x, y],
    [x + width, y],
    [x + width, y + height],
    [x, y + height],
  ]
  return radius ? rounded(corners, radius) : polygon(corners)
}

export const star = (
  center: Point,
  points: number,
  outer: number,
  inner: number
): Point[] =>
  Array.from({ length: points * 2 }, (_, index) =>
    polar(center, index % 2 === 0 ? outer : inner, (index * 180) / points - 90)
  )

export const sampled = (
  count: number,
  at: (t: number) => Point
): readonly Point[] =>
  Array.from({ length: count }, (_, index) => at(index / (count - 1)))

export const stroke = (
  path: readonly Point[],
  width: number | ((t: number) => number),
  smooth = true
): Outline => {
  const half = (t: number) => (typeof width === 'number' ? width : width(t)) / 2
  const last = path.length - 1
  const sides = path.map((point, index) => {
    const from = path[Math.max(0, index - 1)]!
    const to = path[Math.min(last, index + 1)]!
    const length = Math.hypot(to[0] - from[0], to[1] - from[1])
    const forward: Point = [
      (to[0] - from[0]) / length,
      (to[1] - from[1]) / length,
    ]
    const reach = half(index / last)
    return {
      point,
      forward,
      reach,
      left: offset(point, [forward[1], -forward[0]], reach),
      right: offset(point, [-forward[1], forward[0]], reach),
    }
  })
  const cap = (end: (typeof sides)[number], sign: 1 | -1) => {
    const ahead: Point = [end.forward[0] * sign, end.forward[1] * sign]
    const [near, far] = sign > 0 ? [end.left, end.right] : [end.right, end.left]
    return [
      corner(near),
      control(offset(near, ahead, end.reach)),
      corner(offset(end.point, ahead, end.reach)),
      control(offset(far, ahead, end.reach)),
      corner(far),
    ]
  }
  const side = smooth ? control : corner
  return [
    ...sides.slice(1, -1).map((entry) => side(entry.left)),
    ...cap(sides[last]!, 1),
    ...sides
      .slice(1, -1)
      .map((entry) => side(entry.right))
      .reverse(),
    ...cap(sides[0]!, -1),
  ]
}

export const moved = (
  outline: Outline,
  change: (point: Point) => Point
): Outline =>
  outline.map((point) => {
    const [x, y] = change([point.x, point.y])
    return { ...point, x, y }
  })

export const mirrored = (outline: Outline, axisX: number) =>
  moved(outline, ([x, y]) => [axisX * 2 - x, y])

const towards = (from: Point, to: Point, distance: number): Point => {
  const length = Math.hypot(to[0] - from[0], to[1] - from[1])
  const step = Math.min(distance, length / 2) / length
  return [
    from[0] + (to[0] - from[0]) * step,
    from[1] + (to[1] - from[1]) * step,
  ]
}

const offset = (point: Point, direction: Point, distance: number): Point => [
  point[0] + direction[0] * distance,
  point[1] + direction[1] * distance,
]
