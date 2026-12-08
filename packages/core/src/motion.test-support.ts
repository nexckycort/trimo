import type { MotionTrack } from './motion-track.ts'

export const FRAME_US = 33_333

export const trackOf = (
  count: number,
  step: (index: number) => Partial<{
    dx: number
    dy: number
    rotation: number
    scale: number
    confidence: number
    cut: boolean
  }>
): MotionTrack => {
  const steps = Array.from({ length: count }, (_, index) =>
    index === 0 ? {} : step(index)
  )
  return {
    version: 2,
    width: 320,
    height: 180,
    timesUs: steps.map((_, index) => index * FRAME_US),
    dx: steps.map((sample) => sample.dx ?? 0),
    dy: steps.map((sample) => sample.dy ?? 0),
    rotation: steps.map((sample) => sample.rotation ?? 0),
    scale: steps.map((sample) => sample.scale ?? 1),
    confidence: steps.map((sample) => sample.confidence ?? 1),
    cut: steps.map((sample) => sample.cut ?? false),
  }
}

export const pathOf = (steps: readonly number[]) =>
  steps.map((_, index) =>
    steps.slice(0, index + 1).reduce((sum, step) => sum + step, 0)
  )

export const roughness = (path: readonly number[]) =>
  path
    .slice(2)
    .reduce(
      (sum, position, index) =>
        sum +
        Math.abs(position - 2 * (path[index + 1] ?? 0) + (path[index] ?? 0)),
      0
    )

export const shake = (index: number) => ({
  dx: 0.004 * Math.sin(index * 2.1) + 0.003 * Math.sin(index * 0.9),
  dy: 0.003 * Math.cos(index * 1.7),
  rotation: 0.002 * Math.sin(index * 1.3),
})
