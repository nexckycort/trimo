import { describe, expect, test } from 'bun:test'
import type { MotionTrack } from './motion-track.ts'
import {
  FRAME_US,
  pathOf,
  roughness,
  shake,
  trackOf,
} from './motion.test-support.ts'
import {
  maxStabilizationZoom,
  smoothingUs,
  stabilizationOf,
  zoomFor,
} from './stabilization-smoothing.ts'
import { requiredZoom, sampleStabilization } from './stabilization.ts'

const largest = (values: readonly number[]) =>
  values.reduce((most, value) => Math.max(most, Math.abs(value)), 0)

const gentle = (index: number) => ({
  dx: 0.002 * Math.sin(index * 2.1) + 0.0015 * Math.sin(index * 0.9),
  dy: 0.0015 * Math.cos(index * 1.7),
})

const panAt = (timesUs: readonly number[]): MotionTrack => ({
  ...trackOf(timesUs.length, () => ({})),
  timesUs,
  dx: timesUs.map((time, index) =>
    index === 0 ? 0 : (time - (timesUs[index - 1] ?? 0)) * 0.2e-6
  ),
})

const jitter = (points: readonly { x: number; y: number }[]) =>
  roughness(points.map((point) => point.x)) +
  roughness(points.map((point) => point.y))

const whipPan = (cut: boolean) =>
  stabilizationOf(
    trackOf(240, (index) =>
      index >= 120 && index < 124 ? { confidence: 0, cut } : shake(index)
    ),
    1
  )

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

describe('zoomFor', () => {
  test('requires infinite zoom when the residual leaves no crop', () => {
    expect(zoomFor(0.5, 0, 0, 1, 1)).toBe(Infinity)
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

describe('shots and deliberate motion', () => {
  test('a pan, a cut and a still shot: neither shot bleeds into the other', () => {
    const stabilization = stabilizationOf(
      trackOf(180, (index) => {
        if (index < 90) return { dx: 0.01 }
        return index === 90 ? { dx: 0.4 } : {}
      }),
      1
    )

    expect(largest(stabilization.tx.slice(0, 90))).toBeLessThan(1e-4)
    expect(largest(stabilization.tx.slice(90))).toBeLessThan(1e-4)
    expect(stabilization.zoom).toBeLessThan(1.005)
  })

  test('one garbage step in a still clip is dropped, not followed', () => {
    const stabilization = stabilizationOf(
      trackOf(120, (index) => (index === 60 ? { dx: 0.12 } : {})),
      1
    )

    expect(stabilization.zoom).toBe(1)
    expect(stabilization.tx.every((value) => value === 0)).toBe(true)
  })

  test('a 2 s pan between two still shots is followed, not fought', () => {
    const track = trackOf(120, (index) =>
      index > 30 && index <= 90 ? { dx: 0.01 } : {}
    )

    expect(stabilizationOf(track, 1).zoom).toBeLessThan(1.07)
    expect(stabilizationOf(track, 0.6).zoom).toBeLessThan(1.05)
    expect(stabilizationOf(track, 0.3).zoom).toBeLessThan(1.03)
  })

  test('one bump in a long gentle clip does not raise the zoom of the clip', () => {
    const gentleOnly = stabilizationOf(trackOf(900, gentle), 1)
    const bumped = stabilizationOf(
      trackOf(900, (index) => {
        if (index >= 450 && index < 453) return { dx: 0.02 + gentle(index).dx }
        if (index >= 453 && index < 456) return { dx: -0.02 + gentle(index).dx }
        return gentle(index)
      }),
      1
    )

    expect(bumped.zoom).toBeLessThan(gentleOnly.zoom + 0.006)
    expect(bumped.zoom).toBeLessThan(maxStabilizationZoom(1) - 0.1)
  })

  test('a steady pan at a variable frame rate stays steady', () => {
    const jittered = Array.from({ length: 240 }, (_, index) =>
      Math.round(index * 16_667 + (index % 3) * 4_000)
    )
    const slowing = Array.from({ length: 240 }, (_, index) =>
      index < 120 ? index * FRAME_US : 120 * FRAME_US + (index - 120) * 41_667
    )

    expect(largest(stabilizationOf(panAt(jittered), 1).tx)).toBeLessThan(2e-4)
    expect(largest(stabilizationOf(panAt(slowing), 1).tx)).toBeLessThan(2e-4)
  })
})

describe('confidence and cuts from the analyzer', () => {
  test('a frame the analyzer could not estimate keeps the motion of a pan', () => {
    const stabilization = stabilizationOf(
      trackOf(120, (index) =>
        index % 10 === 5 ? { confidence: 0 } : { dx: 0.004 }
      ),
      1
    )

    expect(largest(stabilization.tx)).toBeLessThan(1e-4)
  })

  test('a cut flagged by the analyzer splits the shots', () => {
    const stabilization = stabilizationOf(
      trackOf(180, (index) => {
        if (index < 90) return { dx: 0.01 }
        return index === 90 ? { dx: 0.05, cut: true } : {}
      }),
      1
    )

    expect(largest(stabilization.tx)).toBeLessThan(1e-4)
  })

  test('a cut the analyzer could not estimate still splits the shots', () => {
    const stabilization = stabilizationOf(
      trackOf(180, (index) => {
        if (index < 90) return { dx: 0.01 }
        return index === 90 ? { confidence: 0, cut: true } : {}
      }),
      1
    )

    expect(largest(stabilization.tx)).toBeLessThan(1e-4)
    expect(stabilization.zoom).toBe(1)
  })

  test('a run of unestimated frames flagged as cuts, like a whip pan, is a gap, not a cut', () => {
    expect(whipPan(true)).toEqual(whipPan(false))
  })

  test('a long run of frames without an estimate splits the shots', () => {
    const stabilization = stabilizationOf(
      trackOf(180, (index) => {
        if (index < 60) return { dx: 0.01 }
        return index < 80 ? { confidence: 0 } : {}
      }),
      1
    )

    expect(largest(stabilization.tx.slice(80))).toBeLessThan(1e-4)
  })
})

describe('the sign convention', () => {
  test('the correction holds still a scene point the track says shakes', () => {
    const shaky = trackOf(240, (index) => ({
      ...shake(index),
      scale: 1 + 0.002 * Math.sin(index * 1.4),
    }))
    const turning = trackOf(240, (index) => ({
      rotation: 0.01 * Math.sin(index * 2.3),
    }))

    expect(steadiness(shaky)).toBeLessThan(0.2)
    expect(steadiness(turning)).toBeLessThan(0.2)
  })

  test('a shake that needs a deep crop is cancelled in the zoomed picture too', () => {
    const rough = trackOf(240, (index) => ({
      dx: 0.03 * Math.sin(index * 2.1),
      dy: 0.03 * Math.cos(index * 1.7),
    }))

    expect(stabilizationOf(rough, 1).zoom).toBeGreaterThan(1.05)
    expect(steadiness(rough)).toBeLessThan(0.02)
  })
})

describe('a sway wider than the crop', () => {
  const swaying = trackOf(600, (index) => ({
    dx: 0.004 * Math.cos(index * 0.05) + 0.012 * Math.sin(index * 1.5),
  }))

  test('is followed with a shorter window, so the jitter on it still goes', () => {
    expect(steadiness(swaying, 0.6)).toBeLessThan(0.05)
  })

  test('never needs more than the cap', () => {
    expect(stabilizationOf(swaying, 0.6).zoom).toBeLessThanOrEqual(
      maxStabilizationZoom(0.6) + 1e-3
    )
  })
})

const steadiness = (track: MotionTrack, strength = 1) => {
  const width = 320
  const height = 180
  const stabilization = stabilizationOf(track, strength)
  const center = { x: width / 2, y: height / 2 }
  const source = track.timesUs.reduce<{ x: number; y: number }[]>(
    (points, _, index) => {
      const previous = points[index - 1] ?? { x: 300, y: 20 }
      const cos = Math.cos(track.rotation[index] ?? 0)
      const sin = Math.sin(track.rotation[index] ?? 0)
      const x = previous.x - center.x
      const y = previous.y - center.y
      const scale = track.scale[index] ?? 1
      return [
        ...points,
        {
          x:
            center.x +
            scale * (cos * x - sin * y) +
            (track.dx[index] ?? 0) * width,
          y:
            center.y +
            scale * (sin * x + cos * y) +
            (track.dy[index] ?? 0) * height,
        },
      ]
    },
    []
  )
  const shown = source.map((point, index) => {
    const correction = sampleStabilization(
      stabilization,
      track.timesUs[index] ?? 0
    )
    const factor = stabilization.zoom * correction.scale
    const cos = Math.cos(correction.rotation)
    const sin = Math.sin(correction.rotation)
    const x = point.x - center.x
    const y = point.y - center.y
    return {
      x: center.x + correction.tx * width + factor * (cos * x - sin * y),
      y: center.y + correction.ty * height + factor * (sin * x + cos * y),
    }
  })
  return jitter(shown) / jitter(source)
}
