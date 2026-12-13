import { describe, expect, test } from 'bun:test'
import {
  decodeMotionTrack,
  MOTION_SAMPLE_INTERVAL_US,
  MOTION_TRACK_VERSION,
} from '@trimo/core'
import { analysisSize, createMotionTrack } from './track.ts'

const frames = (fps: number) =>
  Array.from({ length: fps }, (_, index) =>
    Math.round((index * 1_000_000) / fps)
  )

const analyzed = (times: number[]) => {
  const track = createMotionTrack(320, 180)
  times.forEach((timeUs) => {
    if (track.wants(timeUs)) track.add(timeUs, SHIFT)
  })
  return decodeMotionTrack(track.encode())?.timesUs
}

const SHIFT = {
  dx: -0.0123456789,
  dy: 0.002,
  rotation: 0.0001,
  scale: 1.0002,
  confidence: 0.8765432,
  cut: false,
}

describe('analysisSize', () => {
  test('fits the long side in 320 px, upright', () => {
    expect(analysisSize(1920, 1080)).toEqual({ width: 320, height: 180 })
    expect(analysisSize(1080, 1920)).toEqual({ width: 180, height: 320 })
  })

  test('never upscales a small video', () => {
    expect(analysisSize(160, 90)).toEqual({ width: 160, height: 90 })
  })
})

describe('createMotionTrack', () => {
  test('uses the shared 9 ms analysis interval', () => {
    expect(MOTION_SAMPLE_INTERVAL_US).toBe(9_000)
    expect(analyzed([0, 8_999, 9_000, 14_000, 18_000])).toEqual([
      0, 9_000, 18_000,
    ])
  })

  test('analyzes every frame up to 60 fps', () => {
    expect(analyzed(frames(24))).toEqual(frames(24))
    expect(analyzed(frames(30))).toEqual(frames(30))
    expect(analyzed(frames(60))).toEqual(frames(60))
    expect(analyzed(frames(60).map((timeUs) => timeUs * 1.001))).toHaveLength(
      60
    )
  })

  test('analyzes every other frame at 120 fps', () => {
    expect(analyzed(frames(120))).toEqual(
      frames(120).filter((_, index) => index % 2 === 0)
    )
  })

  test('follows a variable frame rate by its real times', () => {
    const times = [0, 16_683, 50_016, 66_700, 83_383, 133_433, 150_116]
    expect(analyzed(times)).toEqual(times)
  })

  test('starts with the identity and rounds to a millionth', () => {
    const track = createMotionTrack(320, 180)
    track.add(0, { ...SHIFT, cut: true })
    track.add(33_333.4, SHIFT)
    track.add(66_667, { ...SHIFT, confidence: 0, cut: true })
    expect(decodeMotionTrack(track.encode())).toEqual({
      version: MOTION_TRACK_VERSION,
      width: 320,
      height: 180,
      timesUs: [0, 33_333, 66_667],
      dx: [0, -0.012346, -0.012346],
      dy: [0, 0.002, 0.002],
      rotation: [0, 0.0001, 0.0001],
      scale: [1, 1.0002, 1.0002],
      confidence: [1, 0.876543, 0],
      cut: [false, false, true],
    })
  })

  test('clamps a negative first timestamp to zero', () => {
    const track = createMotionTrack(320, 180)
    track.add(-20_000, SHIFT)
    expect(track.wants(5_000)).toBe(false)
    expect(track.wants(30_000)).toBe(true)
    expect(decodeMotionTrack(track.encode())?.timesUs).toEqual([0])
  })

  test('an empty track is valid', () => {
    expect(decodeMotionTrack(createMotionTrack(320, 180).encode())).not.toBe(
      null
    )
  })
})
