import { expect, test } from 'bun:test'
import { EditOp } from '@trimo/agent'
import { buildMotionScene, buildVectorScene } from '@trimo/core'
import { Schema } from 'effect'
import { motionOps } from './motion-tools.js'

test('motion operations use the existing wire protocol', () => {
  const scene = buildMotionScene({
    preset: 'route',
    title: 'Road trip',
    startUs: 1_000_000,
    durationUs: 3_000_000,
    points: [
      { x: 0, y: 0 },
      { x: 1, y: 1 },
    ],
  })
  let i = 0
  const ops = motionOps(
    scene,
    ['/tmp/route.png', '/tmp/marker.png'],
    () => `id-${++i}`
  )
  const decoded = Schema.decodeUnknownSync(Schema.Array(EditOp))(ops)
  expect(decoded.filter((op) => op.op === 'add_overlay')).toHaveLength(2)
  expect(decoded.filter((op) => op.op === 'set_keyframe')).toHaveLength(4)
  expect(decoded[0]).toMatchObject({
    op: 'add_text',
    startUs: 1_000_000,
    endUs: 4_000_000,
  })
})

test('vector operations keep each layer independently editable', () => {
  const scene = buildVectorScene({
    startUs: 0,
    durationUs: 1_000_000,
    layers: [
      {
        shape: 'ring',
        color: '#ffffff',
        frames: [
          { offsetUs: 0, x: 0.5, y: 0.5, scale: 0.5, rotation: 0, opacity: 1 },
          {
            offsetUs: 999_999,
            x: 0.6,
            y: 0.5,
            scale: 0.5,
            rotation: 45,
            opacity: 1,
          },
        ],
      },
    ],
  })
  const decoded = Schema.decodeUnknownSync(Schema.Array(EditOp))(
    motionOps(scene, ['/tmp/ring.png'])
  )
  expect(decoded.map((op) => op.op)).toEqual([
    'add_overlay',
    'set_keyframe',
    'set_keyframe',
  ])
})
