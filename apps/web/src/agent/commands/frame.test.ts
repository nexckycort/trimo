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

const fakePlayback = (timeUs: number, rate: number) => {
  const state = { timeUs, rate }
  const transport = { action: 0 }
  return {
    state,
    playback: {
      playheadUs: () => state.timeUs,
      rate: () => state.rate,
      transportGeneration: () => transport.action,
      seek: (us: number) => {
        transport.action++
        state.timeUs = us
        state.rate = 0
      },
      setRate: (next: number) => {
        transport.action++
        state.rate = next
      },
    },
  }
}

describe('playhead after a frame capture', () => {
  it('puts the playhead back and resumes playback', async () => {
    const fake = fakePlayback(3_000_000, 1)
    await borrowPlayhead(
      fake.playback,
      async () => {
        fake.playback.seek(1_000_000)
        return 1_000_000
      },
      async (frameUs) => frameUs
    )
    expect(fake.state).toEqual({ timeUs: 3_000_000, rate: 1 })
  })

  it('resumes playback after capturing the frame at the playhead', async () => {
    const fake = fakePlayback(3_000_000, 1)
    await borrowPlayhead(
      fake.playback,
      async () => {
        fake.playback.seek(fake.playback.playheadUs())
        return 3_000_000
      },
      async (frameUs) => frameUs
    )
    expect(fake.state).toEqual({ timeUs: 3_000_000, rate: 1 })
  })

  it.each([2, -4])('restores shuttle playback at %sx', async (rate) => {
    const fake = fakePlayback(3_000_000, rate)
    await borrowPlayhead(
      fake.playback,
      async () => {
        fake.playback.seek(1_000_000)
        return 1_000_000
      },
      async (frameUs) => frameUs
    )
    expect(fake.state).toEqual({ timeUs: 3_000_000, rate })
  })

  it('leaves a playhead the user moves while the frame renders', async () => {
    const fake = fakePlayback(3_000_000, -4)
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
    expect(fake.state).toEqual({ timeUs: 2_000_000, rate: 0 })
  })

  it('keeps a transport change the user makes while the frame renders', async () => {
    const fake = fakePlayback(3_000_000, 2)
    await borrowPlayhead(
      fake.playback,
      () => {
        fake.playback.seek(1_000_000)
        return Promise.resolve().then(() => {
          fake.playback.setRate(-2)
          return 1_000_000
        })
      },
      async (frameUs) => frameUs
    )
    expect(fake.state).toEqual({ timeUs: 1_000_000, rate: -2 })
  })

  it('stays paused when the user stops during a frame capture', async () => {
    const fake = fakePlayback(3_000_000, 1)
    await borrowPlayhead(
      fake.playback,
      async () => {
        fake.playback.seek(1_000_000)
        return 1_000_000
      },
      async () => fake.playback.setRate(0)
    )
    expect(fake.state).toEqual({ timeUs: 3_000_000, rate: 0 })
  })

  it('puts the playhead back when the user pauses an already paused editor', async () => {
    const fake = fakePlayback(3_000_000, 0)
    await borrowPlayhead(
      fake.playback,
      async () => {
        fake.playback.seek(1_000_000)
        return 1_000_000
      },
      async () => fake.playback.setRate(0)
    )
    expect(fake.state).toEqual({ timeUs: 3_000_000, rate: 0 })
  })

  it('restores the playhead when the capture fails', async () => {
    const fake = fakePlayback(3_000_000, 0)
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
    expect(fake.state).toEqual({ timeUs: 3_000_000, rate: 0 })
  })
})
