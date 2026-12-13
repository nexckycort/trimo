import type { GraphicShape } from './graphic-shapes.ts'
import type { MotionFrame, MotionScene } from './motion-scenes.ts'

export const VECTOR_SHAPES = [
  'rectangle',
  'ellipse',
  'triangle',
  'ring',
  'star',
] as const
export type VectorShape = (typeof VECTOR_SHAPES)[number]
export type VectorPrimitive = {
  shape: VectorShape
  color: string
  frames: readonly MotionFrame[]
}
export type VectorSceneInput = {
  startUs: number
  durationUs: number
  layers: readonly VectorPrimitive[]
}
const between = (n: number, min: number, max: number) =>
  Number.isFinite(n) && n >= min && n <= max

export function primitiveShapes(
  shape: VectorShape,
  color: string
): GraphicShape[] {
  if (!VECTOR_SHAPES.includes(shape) || !/^#[a-f0-9]{6}$/i.test(color))
    throw new Error('Invalid vector shape or color')
  const polygon = (points: readonly (readonly [number, number])[]) => [
    {
      kind: 'polygon' as const,
      color,
      points: points.map(([x, y]) => ({ x, y })),
    },
  ]
  return {
    rectangle: [
      {
        kind: 'rect' as const,
        color,
        x: 16,
        y: 16,
        width: 480,
        height: 480,
        radius: 32,
      },
    ],
    ellipse: [
      { kind: 'ellipse' as const, color, cx: 256, cy: 256, rx: 240, ry: 240 },
    ],
    triangle: polygon([
      [256, 16],
      [496, 496],
      [16, 496],
    ]),
    ring: [
      {
        kind: 'ring' as const,
        color,
        cx: 256,
        cy: 256,
        rx: 210,
        ry: 210,
        width: 60,
      },
    ],
    star: polygon([
      [256, 16],
      [312, 182],
      [486, 182],
      [346, 286],
      [400, 454],
      [256, 350],
      [112, 454],
      [166, 286],
      [26, 182],
      [200, 182],
    ]),
  }[shape]
}

export function buildVectorScene(input: VectorSceneInput): MotionScene {
  if (
    !Number.isSafeInteger(input.startUs) ||
    input.startUs < 0 ||
    !Number.isSafeInteger(input.durationUs) ||
    !between(input.durationUs, 500_000, 60_000_000) ||
    !Number.isSafeInteger(input.startUs + input.durationUs)
  )
    throw new Error('Invalid vector scene timing')
  if (input.layers.length < 1 || input.layers.length > 16)
    throw new Error('Expected 1–16 vector layers')
  const graphics = input.layers.map((layer, index) => {
    const frames = layer.frames.map((frame) => ({ ...frame }))
    if (!frames.length || frames.length > 40 || frames[0]!.offsetUs !== 0)
      throw new Error('Each vector layer needs 1–40 keyframes starting at zero')
    const valid = frames.every(
      (f, i) =>
        Number.isSafeInteger(f.offsetUs) &&
        between(f.offsetUs, 0, input.durationUs - 1) &&
        (i === 0 || f.offsetUs - frames[i - 1]!.offsetUs >= 51_000) &&
        between(f.x, 0, 1) &&
        between(f.y, 0, 1) &&
        between(f.scale, 0.05, 4) &&
        between(f.opacity, 0, 1) &&
        between(f.rotation, -180, 180)
    )
    if (!valid) throw new Error('Invalid vector keyframe')
    return {
      name: `vector-${index}`,
      shapes: primitiveShapes(layer.shape, layer.color),
      frames,
    }
  })
  const operations = graphics.reduce(
    (total, graphic) => total + 1 + graphic.frames.length,
    0
  )
  if (operations > 200) throw new Error('Vector scene exceeds 200 operations')
  return {
    startUs: input.startUs,
    durationUs: input.durationUs,
    texts: [],
    graphics,
  }
}
