import { expect, test } from 'bun:test'
import { evaluateMotionGraphic } from './motion-scenes.ts'
import {
  buildVectorScene,
  primitiveShapes,
  VECTOR_SHAPES,
} from './vector-scenes.ts'

const from = {
  offsetUs: 0,
  x: 0.2,
  y: 0.4,
  scale: 0.4,
  rotation: 170,
  opacity: 0,
}
const to = { ...from, offsetUs: 1_000_000, x: 0.8, rotation: -170, opacity: 1 }
const timing = { startUs: 0, durationUs: 2_000_000 }

test('vector primitives compile to independent layers and interpolate shortest turns', () => {
  const scene = buildVectorScene({
    ...timing,
    layers: VECTOR_SHAPES.map((shape) => ({
      shape,
      color: '#abcdef',
      frames: [from, to],
    })),
  })
  expect(scene.graphics).toHaveLength(5)
  const firstLayer = scene.graphics[0]
  if (!firstLayer) throw new Error('missing vector layer')
  expect(evaluateMotionGraphic(firstLayer, 500_000)).toMatchObject({
    x: 0.5,
    rotation: 180,
    opacity: 0.5,
  })
  expect(evaluateMotionGraphic(firstLayer, 1_000_000)).toEqual(to)
})

test('rejects unsafe colors and keyframes closer than snap threshold', () => {
  expect(() => primitiveShapes('ring', '<script>')).toThrow()
  expect(() =>
    buildVectorScene({
      ...timing,
      layers: [
        {
          shape: 'ellipse',
          color: '#ffffff',
          frames: [from, { ...to, offsetUs: 1 }],
        },
      ],
    })
  ).toThrow()
})
