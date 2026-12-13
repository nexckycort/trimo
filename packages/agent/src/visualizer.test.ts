import { expect, test } from 'bun:test'
import { Schema } from 'effect'
import { VisualizerParams } from './visualizer.ts'

const valid = {
  startUs: 0,
  durationUs: 3_000_000,
  sourceStartUs: 0,
  mode: 'spectrum',
  color: '#ffb454',
  fps: 30,
  x: 0.5,
  y: 0.78,
  scale: 0.8,
}
const decode = Schema.decodeUnknownResult(VisualizerParams)

test('accepts the documented visualizer settings', () => {
  expect(decode(valid)._tag).toBe('Success')
  expect(decode({ ...valid, mode: 'waveform', ifRevision: 4 })._tag).toBe(
    'Success'
  )
})

test('rejects durations, frame rates, scales, colors and modes outside the bounds', () => {
  for (const bad of [
    { durationUs: 499_999 },
    { durationUs: 60_000_001 },
    { fps: 23 },
    { fps: 61 },
    { scale: 0.04 },
    { scale: 4.1 },
    { color: 'red;script' },
    { mode: 'bars' },
    { x: 1.1 },
    { startUs: -1 },
    { sourceStartUs: 0.5 },
  ])
    expect(decode({ ...valid, ...bad })._tag).toBe('Failure')
})
