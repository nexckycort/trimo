import { describe, expect, test } from 'bun:test'
import { decodeMotionTrack, MOTION_SAMPLE_INTERVAL_US } from '@trimo/core'
import { analysisSize, createMotionTrack } from './track.ts'

const frames = (fps: number) =>
  Array.from({ length: fps }, (_, index) =>
    Math.round((index * 1_000_000) / fps)
  )

const kept = (times: number[]) =>
  times.reduce<number[]>((analyzed, timeUs) => {
    const last = analyzed.at(-1)
    if (last === undefined || timeUs >= last + MOTION_SAMPLE_INTERVAL_US)
      analyzed.push(timeUs)
    return analyzed
  }, [])

const SHIFT = { dx: -0.0123456789, dy: 0.002, rotation: 0.0001, scale: 1.0002 }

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
  test('analyzes a frame only after the sample interval', () => {
    const at30 = createMotionTrack(320, 180)
    const at60 = createMotionTrack(320, 180)
    frames(30).forEach((timeUs) => {
      if (at30.wants(timeUs)) at30.add(timeUs, SHIFT)
    })
    frames(60).forEach((timeUs) => {
      if (at60.wants(timeUs)) at60.add(timeUs, SHIFT)
    })
    expect(decodeMotionTrack(at30.encode())?.timesUs).toEqual(kept(frames(30)))
    expect(decodeMotionTrack(at60.encode())?.timesUs).toEqual(kept(frames(60)))
  })

  test('starts with the identity and rounds to a millionth', () => {
    const track = createMotionTrack(320, 180)
    track.add(0, SHIFT)
    track.add(33_333, SHIFT)
    expect(decodeMotionTrack(track.encode())).toEqual({
      version: 1,
      width: 320,
      height: 180,
      timesUs: [0, 33_333],
      dx: [0, -0.012346],
      dy: [0, 0.002],
      rotation: [0, 0.0001],
      scale: [1, 1.0002],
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
