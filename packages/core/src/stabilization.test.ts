import { describe, expect, test } from 'bun:test'
import { shake, trackOf } from './motion.test-support.ts'
import { stabilizationOf } from './stabilization-smoothing.ts'
import {
  decodeStabilization,
  encodeStabilization,
  requiredZoom,
  STABILIZATION_TOLERANCE_US,
  sampleStabilization,
} from './stabilization.ts'

const IDENTITY = { tx: 0, ty: 0, rotation: 0, scale: 1 }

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

describe('sampleStabilization', () => {
  const stabilization = {
    version: 2 as const,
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

  test('holds the last sample at or before the frame, never mixing two', () => {
    expect(sampleStabilization(stabilization, 250_000).tx).toBe(0.02)
    expect(sampleStabilization(stabilization, 397_000).rotation).toBe(0.1)
  })

  test('takes a sample a hair after the frame time as that frame', () => {
    expect(
      sampleStabilization(stabilization, 400_000 - STABILIZATION_TOLERANCE_US)
        .tx
    ).toBe(0.04)
    expect(
      sampleStabilization(
        stabilization,
        400_000 - STABILIZATION_TOLERANCE_US - 1
      ).tx
    ).toBe(0.02)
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

  test('writes into a reused correction, so a render loop allocates nothing', () => {
    const out = { ...IDENTITY }

    expect(sampleStabilization(stabilization, 400_000, out)).toBe(out)
    expect(out.tx).toBe(0.04)
    expect(sampleStabilization(stabilization, 0, out)).toBe(out)
    expect(out).toEqual({ tx: 0, ty: 0.01, rotation: 0, scale: 1 })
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
      decodeStabilization(JSON.stringify({ ...stabilization, version: 1 }))
    ).toBe(null)
    expect(
      decodeStabilization(JSON.stringify({ ...stabilization, zoom: 0.9 }))
    ).toBe(null)
  })
})
