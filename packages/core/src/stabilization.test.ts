import { describe, expect, test } from 'bun:test'
import type { MotionTrack } from './motion-track.ts'
import {
  decodeStabilization,
  encodeStabilization,
  maxStabilizationZoom,
  requiredZoom,
  sampleStabilization,
  smoothingUs,
  stabilizationOf,
} from './stabilization.ts'

const FRAME_US = 33_333
const IDENTITY = { tx: 0, ty: 0, rotation: 0, scale: 1 }

const trackOf = (
  count: number,
  step: (index: number) => Partial<{
    dx: number
    dy: number
    rotation: number
    scale: number
  }>
): MotionTrack => {
  const steps = Array.from({ length: count }, (_, index) =>
    index === 0 ? {} : step(index)
  )
  return {
    version: 1,
    width: 320,
    height: 180,
    timesUs: steps.map((_, index) => index * FRAME_US),
    dx: steps.map((sample) => sample.dx ?? 0),
    dy: steps.map((sample) => sample.dy ?? 0),
    rotation: steps.map((sample) => sample.rotation ?? 0),
    scale: steps.map((sample) => sample.scale ?? 1),
  }
}

const pathOf = (steps: readonly number[]) =>
  steps.map((_, index) =>
    steps.slice(0, index + 1).reduce((sum, step) => sum + step, 0)
  )

const roughness = (path: readonly number[]) =>
  path
    .slice(2)
    .reduce(
      (sum, position, index) =>
        sum +
        Math.abs(position - 2 * (path[index + 1] ?? 0) + (path[index] ?? 0)),
      0
    )

const shake = (index: number) => ({
  dx: 0.004 * Math.sin(index * 2.1) + 0.003 * Math.sin(index * 0.9),
  dy: 0.003 * Math.cos(index * 1.7),
  rotation: 0.002 * Math.sin(index * 1.3),
})

describe('requiredZoom', () => {
  test('is 1 when nothing moves', () => {
    expect(requiredZoom(IDENTITY, 16 / 9)).toBe(1)
  })

  test('a shift of 5% of the frame needs 10% more picture', () => {
    expect(requiredZoom({ ...IDENTITY, tx: 0.05 }, 16 / 9)).toBeCloseTo(1.1)
    expect(requiredZoom({ ...IDENTITY, ty: -0.05 }, 9 / 16)).toBeCloseTo(1.1)
  })

  test('a quarter turn needs the long side to cover the short one', () => {
    expect(
      requiredZoom({ ...IDENTITY, rotation: Math.PI / 2 }, 16 / 9)
    ).toBeCloseTo(16 / 9)
  })

  test('a correction that enlarges the frame needs less zoom', () => {
    expect(requiredZoom({ ...IDENTITY, tx: 0.05, scale: 1.1 }, 1)).toBeCloseTo(
      1
    )
  })
})

describe('stabilizationOf', () => {
  test('a still shot needs no correction and no zoom', () => {
    const stabilization = stabilizationOf(
      trackOf(60, () => ({})),
      1
    )

    expect(stabilization.zoom).toBe(1)
    expect(stabilization.tx.every((value) => value === 0)).toBe(true)
    expect(stabilization.scale.every((value) => value === 1)).toBe(true)
  })

  test('a steady pan is left alone, edges included', () => {
    const stabilization = stabilizationOf(
      trackOf(120, () => ({ dx: 0.004 })),
      1
    )

    expect(Math.max(...stabilization.tx.map(Math.abs))).toBeLessThan(1e-4)
    expect(stabilization.zoom).toBeLessThan(1.001)
  })

  test('shake on a steady pan is smoothed out', () => {
    const track = trackOf(300, (index) => ({
      dx: 0.002 + shake(index).dx,
      dy: shake(index).dy,
    }))
    const stabilization = stabilizationOf(track, 0.6)
    const before = pathOf(track.dx)
    const after = before.map(
      (position, index) => position + (stabilization.tx[index] ?? 0)
    )

    expect(roughness(after)).toBeLessThan(roughness(before) * 0.1)
  })

  test('more strength smooths more', () => {
    const track = trackOf(300, (index) => ({
      dx: 0.01 * Math.sin(index / 6),
    }))
    const stabilized = (strength: number) => {
      const stabilization = stabilizationOf(track, strength)
      return roughness(
        pathOf(track.dx).map(
          (position, index) => position + (stabilization.tx[index] ?? 0)
        )
      )
    }

    expect(stabilized(1)).toBeLessThan(stabilized(0.3))
  })

  test('the zoom covers every sample and stays under the cap', () => {
    const track = trackOf(300, (index) => ({
      dx: 0.05 * Math.sin(index * 1.9),
      dy: 0.04 * Math.cos(index * 0.7),
      rotation: 0.03 * Math.sin(index * 1.1),
      scale: 1 + 0.02 * Math.sin(index * 0.5),
    }))
    const stabilization = stabilizationOf(track, 0.6)

    expect(stabilization.zoom).toBeGreaterThan(1.05)
    expect(stabilization.zoom).toBeLessThanOrEqual(
      maxStabilizationZoom(0.6) + 1e-3
    )
    expect(
      track.timesUs.every(
        (timeUs) =>
          requiredZoom(sampleStabilization(stabilization, timeUs), 320 / 180) <=
          stabilization.zoom
      )
    ).toBe(true)
  })

  test('a gentle shake zooms only as much as it needs', () => {
    const stabilization = stabilizationOf(trackOf(300, shake), 1)

    expect(stabilization.zoom).toBeGreaterThan(1)
    expect(stabilization.zoom).toBeLessThan(maxStabilizationZoom(1) - 0.05)
  })

  test('a cut between two shots is not treated as camera motion', () => {
    const cut = stabilizationOf(
      trackOf(120, (index) => (index === 60 ? { dx: 0.6, dy: -0.4 } : {})),
      1
    )

    expect(cut.zoom).toBe(1)
    expect(cut.tx.every((value) => value === 0)).toBe(true)
  })

  test('keeps the times of the track and one sample per time', () => {
    const track = trackOf(40, shake)
    const stabilization = stabilizationOf(track, 0.3)

    expect(stabilization.timesUs).toEqual(track.timesUs)
    expect(stabilization.rotation).toHaveLength(40)
  })

  test('a track with one frame or none is the identity', () => {
    expect(stabilizationOf(trackOf(1, shake), 1)).toMatchObject({
      zoom: 1,
      tx: [0],
      scale: [1],
    })
    expect(stabilizationOf(trackOf(0, shake), 1)).toMatchObject({
      zoom: 1,
      timesUs: [],
    })
  })
})

describe('sampleStabilization', () => {
  const stabilization = {
    version: 1 as const,
    zoom: 1.1,
    timesUs: [100_000, 200_000, 400_000],
    tx: [0, 0.02, 0.04],
    ty: [0.01, 0.01, -0.01],
    rotation: [0, 0.1, 0],
    scale: [1, 1.02, 1],
  }

  test('returns the sample at its own time', () => {
    expect(sampleStabilization(stabilization, 200_000)).toEqual({
      tx: 0.02,
      ty: 0.01,
      rotation: 0.1,
      scale: 1.02,
    })
  })

  test('interpolates between two samples', () => {
    const correction = sampleStabilization(stabilization, 250_000)

    expect(correction.tx).toBeCloseTo(0.025)
    expect(correction.ty).toBeCloseTo(0.005)
    expect(correction.rotation).toBeCloseTo(0.075)
    expect(correction.scale).toBeCloseTo(1.015)
  })

  test('holds the first and last samples outside the track', () => {
    expect(sampleStabilization(stabilization, 0).ty).toBe(0.01)
    expect(sampleStabilization(stabilization, 9_000_000).tx).toBe(0.04)
  })

  test('is the identity for a file with no samples', () => {
    expect(
      sampleStabilization(
        {
          ...stabilization,
          timesUs: [],
          tx: [],
          ty: [],
          rotation: [],
          scale: [],
        },
        0
      )
    ).toEqual(IDENTITY)
  })
})

describe('the stabilization file', () => {
  test('survives a round trip', () => {
    const stabilization = stabilizationOf(trackOf(30, shake), 0.6)

    expect(decodeStabilization(encodeStabilization(stabilization))).toEqual(
      stabilization
    )
  })

  test('never holds a negative zero', () => {
    const stabilization = stabilizationOf(trackOf(120, shake), 1)

    expect(
      [
        ...stabilization.tx,
        ...stabilization.ty,
        ...stabilization.rotation,
      ].some((value) => Object.is(value, -0))
    ).toBe(false)
  })

  test('rejects another version and a zoom below 1', () => {
    const stabilization = stabilizationOf(trackOf(3, shake), 0.6)

    expect(
      decodeStabilization(JSON.stringify({ ...stabilization, version: 2 }))
    ).toBe(null)
    expect(
      decodeStabilization(JSON.stringify({ ...stabilization, zoom: 0.9 }))
    ).toBe(null)
  })
})

describe('strength', () => {
  test('widens the smoothing window and the crop', () => {
    expect(smoothingUs(0)).toBe(150_000)
    expect(smoothingUs(1)).toBe(1_000_000)
    expect(maxStabilizationZoom(0)).toBeCloseTo(1.04)
    expect(maxStabilizationZoom(1)).toBeCloseTo(1.15)
  })
})
