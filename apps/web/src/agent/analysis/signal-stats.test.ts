import { expect, test } from 'bun:test'
import { createSignalStats } from './signal-stats'

test('measures PCM levels and silence across contiguous input blocks', () => {
  const stats = createSignalStats()
  stats.add(new Float32Array(100), 1, 1000, 1_000_000)
  stats.add(new Float32Array(220), 1, 1000, 1_100_000)
  stats.add(new Float32Array(320).fill(0.5), 1, 1000, 1_320_000)
  expect(stats.finish()).toEqual({
    samples: 640,
    rmsDbfs: -9.03,
    samplePeakDbfs: -6.02,
    silenceThresholdDbfs: -45,
    minSilenceUs: 250_000,
    silence: [{ startUs: 1_000_000, endUs: 1_320_000 }],
  })
})

test('keeps gaps out of PCM observations and represents digital silence without a fake decibel level', () => {
  const stats = createSignalStats()
  stats.add(new Float32Array(160), 1, 1000, 0)
  stats.add(new Float32Array(160), 1, 1000, 500_000)
  expect(stats.finish()).toMatchObject({
    samples: 320,
    rmsDbfs: null,
    samplePeakDbfs: null,
    silence: [],
  })
})

test('a custom threshold and minimum duration decide what counts as silence', () => {
  const stats = createSignalStats(-20, 100_000)
  stats.add(new Float32Array(160).fill(0.05), 1, 1000, 0)
  stats.add(new Float32Array(100).fill(0.5), 1, 1000, 160_000)
  stats.add(new Float32Array(60).fill(0.05), 1, 1000, 260_000)
  stats.add(new Float32Array(100).fill(0.5), 1, 1000, 320_000)
  expect(stats.finish()).toMatchObject({
    silenceThresholdDbfs: -20,
    minSilenceUs: 100_000,
    silence: [{ startUs: 0, endUs: 160_000 }],
  })
})

test('retains both quiet ranges across a gap', () => {
  const stats = createSignalStats()
  stats.add(new Float32Array(255), 1, 1000, 0)
  stats.add(new Float32Array(250), 1, 1000, 500_000)
  expect(stats.finish().silence).toEqual([
    { startUs: 0, endUs: 255_000 },
    { startUs: 500_000, endUs: 750_000 },
  ])
})
