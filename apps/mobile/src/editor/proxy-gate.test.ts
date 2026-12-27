import { describe, expect, test } from 'bun:test'
import {
  blockingPercent,
  opensAtOnce,
  quietPercent,
  canPairProxy,
  prioritizeBlocking,
  takeReadyProxies,
} from './proxy-gate'

const video = (id: string, width: number, height: number) => ({
  id,
  durationUs: 1_000_000,
  width,
  height,
})

const light = video('light', 1280, 720)
const heavy = video('heavy', 1920, 1080)

describe('opensAtOnce', () => {
  test('takes videos up to 720p in either orientation', () => {
    expect(opensAtOnce(video('a', 1280, 720))).toBe(true)
    expect(opensAtOnce(video('a', 720, 1280))).toBe(true)
    expect(opensAtOnce(video('a', 640, 360))).toBe(true)
    expect(opensAtOnce(video('a', 720, 720))).toBe(true)
  })

  test('protects anything larger on either side', () => {
    expect(opensAtOnce(video('a', 1920, 1080))).toBe(false)
    expect(opensAtOnce(video('a', 1282, 720))).toBe(false)
    expect(opensAtOnce(video('a', 1280, 722))).toBe(false)
    expect(opensAtOnce(video('a', 960, 960))).toBe(false)
  })

  test('protects a video whose size is unknown', () => {
    expect(opensAtOnce(video('a', 0, 0))).toBe(false)
    expect(opensAtOnce(video('a', 1280, 0))).toBe(false)
  })
})

describe('blockingPercent', () => {
  test('never blocks a project of light videos', () => {
    expect(blockingPercent([light], { light: 0 }, [])).toBeNull()
  })

  test('counts only the heavy videos of a mixed project', () => {
    expect(blockingPercent([light, heavy], { light: 0, heavy: 0.5 }, [])).toBe(
      50
    )
  })

  test('stops when the heavy ones are done, whatever the light ones lack', () => {
    expect(
      blockingPercent([light, heavy], { light: 0.2, heavy: 1 }, [])
    ).toBeNull()
  })

  test('stops when the heavy ones are skipped', () => {
    expect(
      blockingPercent([light, heavy], { light: 0, heavy: 0.5 }, ['heavy'])
    ).toBeNull()
  })

  test('blocks for a video whose size is unknown', () => {
    expect(blockingPercent([video('raw', 0, 0)], { raw: 0.25 }, [])).toBe(25)
  })
})

describe('quietPercent', () => {
  test('tracks all sizes without a blocking dialog', () => {
    const unknown = video('unknown', 0, 0)
    const uhd = video('uhd', 2160, 3840)
    expect(quietPercent([heavy], { heavy: 0.4 })).toBe(40)
    expect(quietPercent([unknown, uhd], { unknown: 1, uhd: 0.5 })).toBe(75)
    expect(quietPercent([heavy], { heavy: 1 })).toBeNull()
  })

  test('follows light videos from the start', () => {
    expect(quietPercent([light], { light: 0.4 }, [])).toBe(40)
  })

  test('stays out while the dialog is up', () => {
    expect(
      quietPercent([light, heavy], { light: 0, heavy: 0.5 }, [])
    ).toBeNull()
  })

  test('takes over what is still building once the dialog closes', () => {
    expect(quietPercent([light, heavy], { light: 0.5, heavy: 1 }, [])).toBe(75)
    expect(
      quietPercent([light, heavy], { light: 1, heavy: 0.5 }, ['heavy'])
    ).toBe(75)
  })

  test('is gone when nothing is building', () => {
    expect(quietPercent([light, heavy], {}, [])).toBeNull()
    expect(quietPercent([light], { light: 1 }, [])).toBeNull()
    expect(quietPercent([light], { other: 0 }, [])).toBeNull()
  })
})

test('builds blocking clips in playback order before the light ones', () => {
  const portrait = video('portrait', 1080, 1920)
  const small = video('small', 360, 640)
  expect(prioritizeBlocking([light, heavy, small, portrait])).toEqual([
    heavy,
    portrait,
    light,
    small,
  ])
  expect(
    [
      light,
      heavy,
      small,
      portrait,
      video('unknown', 0, 0),
      video('uhd', 3840, 2160),
    ].filter(canPairProxy)
  ).toEqual([heavy, portrait])
})

test('publishes all completed heavy URIs before the final light clip is ready', async () => {
  const second = video('second', 1080, 1920)
  const clips = [light, heavy, second]
  const finished = new Map<string, string>()
  const jobs = clips.map(() => Promise.withResolvers<string>())
  const queued = new Map(
    clips.map((asset, index) => [asset.id, jobs[index]!.promise])
  )
  const results = clips.map(async (asset) => {
    finished.set(asset.id, await queued.get(asset.id)!)
    queued.delete(asset.id)
    return takeReadyProxies(finished, queued, clips, asset, false)
  })
  jobs[2]!.resolve('second.mp4')
  expect(await results[2]).toBeNull()
  jobs[1]!.resolve('heavy.mp4')
  expect(await results[1]).toEqual({ heavy: 'heavy.mp4', second: 'second.mp4' })
  jobs[0]!.resolve('light.mp4')
  expect(await results[0]).toEqual({ light: 'light.mp4' })
})

test('a short final clip shares one preview rebuild with the first light clip', () => {
  const last = video('last', 360, 640)
  const ready = new Map([[light.id, 'first.mp4']])
  const pending = new Map([[last.id, true]])
  expect(
    takeReadyProxies(ready, pending, [light, last], light, true)
  ).toBeNull()
  pending.clear()
  ready.set(last.id, 'last.mp4')
  expect(takeReadyProxies(ready, pending, [light, last], last, false)).toEqual({
    light: 'first.mp4',
    last: 'last.mp4',
  })
})

test('publishes the first proxy without waiting for long or unrelated work', () => {
  const last = { ...video('last', 360, 640), durationUs: 60_000_000 }
  const pending = new Map([[last.id, true]])
  for (const clips of [[light, last], [light]]) {
    expect(
      takeReadyProxies(
        new Map([[light.id, 'first.mp4']]),
        pending,
        clips,
        light,
        true
      )
    ).toEqual({ light: 'first.mp4' })
  }
})
