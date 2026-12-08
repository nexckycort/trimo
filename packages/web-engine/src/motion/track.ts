import {
  MOTION_ANALYSIS_SIZE,
  MOTION_SAMPLE_INTERVAL_US,
  MOTION_TRACK_VERSION,
  type MotionTrack,
} from '@trimo/core'
import type { Estimate } from './estimate.ts'

export const analysisSize = (displayWidth: number, displayHeight: number) => {
  const scale = Math.min(
    1,
    MOTION_ANALYSIS_SIZE / Math.max(displayWidth, displayHeight)
  )
  return {
    width: Math.max(1, Math.round(displayWidth * scale)),
    height: Math.max(1, Math.round(displayHeight * scale)),
  }
}

export const createMotionTrack = (width: number, height: number) => {
  const track = {
    version: MOTION_TRACK_VERSION,
    width,
    height,
    timesUs: [] as number[],
    dx: [] as number[],
    dy: [] as number[],
    rotation: [] as number[],
    scale: [] as number[],
    confidence: [] as number[],
    cut: [] as boolean[],
  } satisfies MotionTrack
  return {
    wants: (timeUs: number) => {
      const last = track.timesUs.at(-1)
      return (
        last === undefined ||
        Math.max(0, Math.round(timeUs)) >= last + MOTION_SAMPLE_INTERVAL_US
      )
    },
    add(timeUs: number, estimate: Estimate) {
      const first = track.timesUs.length === 0
      track.timesUs.push(Math.max(0, Math.round(timeUs)))
      track.dx.push(first ? 0 : round(estimate.dx))
      track.dy.push(first ? 0 : round(estimate.dy))
      track.rotation.push(first ? 0 : round(estimate.rotation))
      track.scale.push(first ? 1 : round(estimate.scale))
      track.confidence.push(first ? 1 : round(estimate.confidence))
      track.cut.push(!first && estimate.cut)
    },
    encode: () => JSON.stringify(track),
  }
}

const round = (value: number) => Math.round(value * 1e6) / 1e6 + 0
