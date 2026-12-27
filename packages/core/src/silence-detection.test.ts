import { expect, test } from 'bun:test'
import {
  createEnergyMeter,
  silencesFromEnergy,
  silencesInSource,
} from './silence-detection.ts'

const options = { thresholdDbfs: -40, minDurationUs: 15_000 }

test('silence windows span PCM chunks and include a final partial window', () => {
  const detector = createEnergyMeter({
    sampleRate: 1000,
    channels: 2,
  })
  const pcm = new Float32Array(130)
  for (let i = 20; i < 40; i++) pcm[2 * i] = 0.1
  for (let i = 50; i < 60; i++) pcm[2 * i + 1] = 0.2
  detector.add(pcm.subarray(0, 14))
  detector.add(pcm.subarray(14))
  expect(
    silencesFromEnergy(detector.finish().energies, {
      ...options,
      windowUs: 10_000,
      endUs: 65_000,
    })
  ).toEqual([{ startUs: 0, endUs: 20_000 }])
  const trailing = createEnergyMeter({
    sampleRate: 1000,
    channels: 1,
  })
  trailing.add(new Float32Array(15).fill(0.001))
  expect(
    silencesFromEnergy(trailing.finish().energies, {
      ...options,
      windowUs: 10_000,
      endUs: 15_000,
    })
  ).toEqual([{ startUs: 0, endUs: 15_000 }])
})

test('detects quiet stretches before and after speech', () => {
  const pcm = Float32Array.from({ length: 4800 }, (_, i) =>
    i >= 1000 && i < 2000 ? 0.3 : 0.0005
  )
  const config = { sampleRate: 1000, channels: 1 }

  const meter = createEnergyMeter(config)
  meter.add(pcm)
  const measured = meter.finish()

  expect(
    silencesFromEnergy(measured.energies, {
      ...options,
      windowUs: measured.windowUs,
      endUs: 4_800_000,
    })
  ).toEqual([
    { startUs: 0, endUs: 1_000_000 },
    { startUs: 2_000_000, endUs: 4_800_000 },
  ])
})

test('a range shorter than the minimum is dropped', () => {
  expect(
    silencesFromEnergy([0, 0, 1, 0, 0, 0], {
      thresholdDbfs: -40,
      minDurationUs: 25_000,
      windowUs: 10_000,
    })
  ).toEqual([{ startUs: 30_000, endUs: 60_000 }])
})

test('silences in a measured source window are offset by where it starts', () => {
  expect(
    silencesInSource(
      {
        fromUs: 1_000_000,
        toUs: 1_060_000,
        windowUs: 10_000,
        energies: [1, 0, 0, 0, 1, 1],
      },
      { thresholdDbfs: -40, minDurationUs: 20_000 }
    )
  ).toEqual([{ startUs: 1_010_000, endUs: 1_040_000 }])
})
