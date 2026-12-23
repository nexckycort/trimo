import { describe, expect, test } from 'bun:test'
import {
  addEnergies,
  CHUNK_US,
  chunkRanges,
  peakCount,
  peakLevels,
  toPeaks,
} from './peaks'

test('a source has 50 peaks a second, counting the last partial one', () => {
  expect(peakCount(2_000_000)).toBe(100)
  expect(peakCount(2_000_001)).toBe(101)
})

test('a long recording is measured in chunks that cover it once', () => {
  expect(chunkRanges(CHUNK_US * 2 + 5)).toEqual([
    { fromUs: 0, toUs: CHUNK_US },
    { fromUs: CHUNK_US, toUs: CHUNK_US * 2 },
    { fromUs: CHUNK_US * 2, toUs: CHUNK_US * 2 + 5 },
  ])
})

describe('gathering measured windows', () => {
  test('keeps the loudest window of each peak, from where the chunk starts', () => {
    const energies = new Float32Array(4)

    addEnergies(
      energies,
      { windowUs: 10_000, energies: [0.25, 0.5, 0.125] },
      40_000
    )

    expect([...energies]).toEqual([0, 0, 0.5, 0.125])
  })

  test('drops windows past the end of the source', () => {
    const energies = new Float32Array(1)

    addEnergies(energies, { windowUs: 10_000, energies: [0.5, 0.5, 1] }, 0)

    expect([...energies]).toEqual([0.5])
  })
})

describe('normalising', () => {
  test('quiet speech fills the lane', () => {
    expect([...toPeaks(Float32Array.of(0.0025, 0.0025))]).toEqual([255, 255])
  })

  test('noise floor alone is not stretched to full height', () => {
    const [level] = toPeaks(Float32Array.of(0.000001, 0.000001))

    expect(level).toBeGreaterThan(0)
    expect(level).toBeLessThan(40)
  })

  test('one click does not flatten the rest', () => {
    const energies = new Float32Array(200).fill(0.01)
    energies[0] = 1

    const peaks = toPeaks(energies)

    expect(peaks[0]).toBe(255)
    expect(peaks[1]).toBe(255)
  })

  test('silence stays flat', () => {
    expect([...toPeaks(new Float32Array(3))]).toEqual([0, 0, 0])
  })
})

test('each coarser level keeps the loudest of four peaks', () => {
  const levels = peakLevels(Uint8Array.of(1, 9, 2, 3, 4, 4, 4, 5, 7))

  expect(levels.map((level) => [...level])).toEqual([
    [1, 9, 2, 3, 4, 4, 4, 5, 7],
    [9, 5, 7],
  ])
})
