import { describe, expect, it } from 'bun:test'
import { playheadRestore, scaledFrameSize } from './frame-model'

describe('captured frame sizing', () => {
  it('keeps the aspect ratio while limiting the long side', () => {
    expect(scaledFrameSize(3840, 2160, 768)).toEqual({
      width: 768,
      height: 432,
    })
  })

  it('does not enlarge a frame smaller than the requested size', () => {
    expect(scaledFrameSize(640, 360, 768)).toEqual({
      width: 640,
      height: 360,
    })
  })

  it('keeps empty dimensions at one pixel', () => {
    expect(scaledFrameSize(0, 0, 768)).toEqual({ width: 1, height: 1 })
  })
})

describe('playhead after a frame capture', () => {
  it('puts the playhead back and resumes playback', () => {
    expect(
      playheadRestore(
        { timeUs: 3_000_000, playing: true },
        1_000_000,
        1_000_000
      )
    ).toEqual({ seekUs: 3_000_000, play: true })
  })

  it('leaves a playhead the user moved during the capture', () => {
    expect(
      playheadRestore(
        { timeUs: 3_000_000, playing: true },
        1_000_000,
        2_000_000
      )
    ).toEqual({ play: false })
  })
})
