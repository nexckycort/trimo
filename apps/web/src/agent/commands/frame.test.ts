import { describe, expect, it } from 'bun:test'
import { borrowPlayhead, scaledFrameSize } from './frame-model'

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

const fakePlayback = (timeUs: number, playing: boolean) => {
  const state = { timeUs, playing }
  return {
    state,
    playback: {
      playheadUs: () => state.timeUs,
      playing: () => state.playing,
      seek: (us: number) => {
        state.timeUs = us
        state.playing = false
      },
      play: () => {
        state.playing = true
      },
    },
  }
}

describe('playhead after a frame capture', () => {
  it('puts the playhead back and resumes playback', async () => {
    const fake = fakePlayback(3_000_000, true)
    await borrowPlayhead(
      fake.playback,
      async () => {
        fake.playback.seek(1_000_000)
        return 1_000_000
      },
      async (frameUs) => frameUs
    )
    expect(fake.state).toEqual({ timeUs: 3_000_000, playing: true })
  })

  it('resumes playback after capturing the frame at the playhead', async () => {
    const fake = fakePlayback(3_000_000, true)
    await borrowPlayhead(
      fake.playback,
      async () => {
        fake.playback.seek(fake.playback.playheadUs())
        return 3_000_000
      },
      async (frameUs) => frameUs
    )
    expect(fake.state).toEqual({ timeUs: 3_000_000, playing: true })
  })

  it('leaves a playhead the user moves while the frame renders', async () => {
    const fake = fakePlayback(3_000_000, true)
    await borrowPlayhead(
      fake.playback,
      () => {
        fake.playback.seek(1_000_000)
        return Promise.resolve().then(() => {
          fake.playback.seek(2_000_000)
          return 1_000_000
        })
      },
      async (frameUs) => frameUs
    )
    expect(fake.state).toEqual({ timeUs: 2_000_000, playing: false })
  })

  it('restores the playhead when the capture fails', async () => {
    const fake = fakePlayback(3_000_000, false)
    await expect(
      borrowPlayhead(
        fake.playback,
        async () => {
          fake.playback.seek(1_000_000)
          return null
        },
        () => Promise.reject(new Error('unavailable'))
      )
    ).rejects.toThrow('unavailable')
    expect(fake.state).toEqual({ timeUs: 3_000_000, playing: false })
  })
})
