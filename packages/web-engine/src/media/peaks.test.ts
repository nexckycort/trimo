import { expect, test } from 'bun:test'
import { addPeaks } from './peaks.ts'

test('each peak keeps the loudest sample of its slice, wherever a packet starts', () => {
  const peaks = new Float32Array(4)
  addPeaks(peaks, Float32Array.from([0.1, -0.6, 0.2, 0.3]), 4, 0, 2)
  addPeaks(peaks, Float32Array.from([0.5, -0.9, 0.05, 0.2]), 4, 1, 2)
  expect([...peaks].map((peak) => Math.round(peak * 100))).toEqual([
    60, 30, 90, 20,
  ])
})

test('samples past the end of the asset are dropped', () => {
  const peaks = new Float32Array(1)
  addPeaks(peaks, Float32Array.from([0.2, 0.4, 0.8]), 4, 0, 2)
  expect([...peaks].map((peak) => Math.round(peak * 100))).toEqual([40])
})
