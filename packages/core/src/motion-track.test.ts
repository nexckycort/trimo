import { describe, expect, test } from 'bun:test'
import { decodeMotionTrack, motionTrackKey } from './motion-track.ts'

const track = {
  version: 1 as const,
  width: 320,
  height: 180,
  timesUs: [0, 33_333, 66_667],
  dx: [0, 0.01, -0.01],
  dy: [0, 0, 0.002],
  rotation: [0, 0.001, 0],
  scale: [1, 1, 1.001],
}

describe('decodeMotionTrack', () => {
  test('reads a track an analyzer wrote', () => {
    expect(decodeMotionTrack(JSON.stringify(track))).toEqual(track)
  })

  test('reads a track with no samples', () => {
    const empty = {
      ...track,
      timesUs: [],
      dx: [],
      dy: [],
      rotation: [],
      scale: [],
    }

    expect(decodeMotionTrack(JSON.stringify(empty))).toEqual(empty)
  })

  test('rejects a track from another version', () => {
    expect(decodeMotionTrack(JSON.stringify({ ...track, version: 2 }))).toBe(
      null
    )
  })

  test('rejects channels that are not one sample per time', () => {
    expect(decodeMotionTrack(JSON.stringify({ ...track, dy: [0, 0] }))).toBe(
      null
    )
  })

  test('rejects times that do not go up', () => {
    expect(
      decodeMotionTrack(
        JSON.stringify({ ...track, timesUs: [0, 40_000, 40_000] })
      )
    ).toBe(null)
  })

  test('rejects a scale that is not positive', () => {
    expect(
      decodeMotionTrack(JSON.stringify({ ...track, scale: [1, 0, 1] }))
    ).toBe(null)
  })

  test('rejects a sample that is not a number', () => {
    expect(
      decodeMotionTrack(JSON.stringify({ ...track, dx: [0, '0.01', 0] }))
    ).toBe(null)
  })

  test('rejects a time that is negative or not whole', () => {
    expect(
      decodeMotionTrack(JSON.stringify({ ...track, timesUs: [-1, 2, 3] }))
    ).toBe(null)
    expect(
      decodeMotionTrack(JSON.stringify({ ...track, timesUs: [0, 1.5, 3] }))
    ).toBe(null)
  })

  test('rejects text that is not JSON', () => {
    expect(decodeMotionTrack('{')).toBe(null)
  })
})

describe('motionTrackKey', () => {
  test('names the track after its asset and the track version', () => {
    expect(motionTrackKey('a1')).toBe('a1.motion1')
  })
})
