import type { MaskShape } from './look-schema.ts'

type Point = readonly [number, number]

const POINTS = 48
const STAR_RADIUS = 0.5
const STAR_INNER = 0.45
const HEART_LOBE = Math.SQRT1_2 * 0.4

const around = (
  count: number,
  point: (angle: number, index: number) => Point
) =>
  Array.from({ length: count }, (_, index) =>
    point((index / count) * 2 * Math.PI, index)
  )

const heartLobe = (side: 1 | -1) =>
  Array.from({ length: POINTS / 2 + 1 }, (_, index): Point => {
    const step = side === 1 ? index : POINTS / 2 - index
    const angle = -Math.PI / 4 + (step / (POINTS / 2)) * Math.PI
    return [
      side * (0.2 + HEART_LOBE * Math.cos(angle)),
      -(0.12 + HEART_LOBE * Math.sin(angle)),
    ]
  })

export const MASK_OUTLINES: Record<
  Exclude<MaskShape, 'linear' | 'mirror'>,
  readonly Point[]
> = {
  circle: around(POINTS, (angle) => [
    0.5 * Math.cos(angle),
    0.5 * Math.sin(angle),
  ]),
  rect: [
    [-0.4, -0.4],
    [0.4, -0.4],
    [0.4, 0.4],
    [-0.4, 0.4],
  ],
  heart: [[0, 0.48], ...heartLobe(1), ...heartLobe(-1)],
  star: around(10, (angle, index) => {
    const radius = STAR_RADIUS * (index % 2 === 0 ? 1 : STAR_INNER)
    return [radius * Math.sin(angle), -radius * Math.cos(angle)]
  }),
}
