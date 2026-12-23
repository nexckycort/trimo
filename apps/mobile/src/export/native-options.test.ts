import { expect, test } from 'bun:test'
import {
  type Asset,
  createProject,
  defaultExportSettings,
  insertClips,
  toExportRequest,
} from '@trimo/core'
import { gainFor, gifDelays, toNativeOptions } from './native-options'
import { createProgressWindow } from './progress-window'

const asset: Asset = {
  id: 'a',
  uri: 'file:///media/a.mp4',
  kind: 'video',
  durationUs: 2_000_000,
  width: 1920,
  height: 1080,
}

const project = insertClips(
  createProject({ id: 'p', name: 'Test', now: 0 }),
  [{ clipId: 'c', asset }],
  0
)

const settings = defaultExportSettings(project)

test('a plain video request sends only the encoder settings', () => {
  const options = toNativeOptions(toExportRequest(project, settings), 0)
  expect(options).toEqual({
    width: settings.resolution.width,
    height: settings.resolution.height,
    fps: settings.fps,
    videoBitrate: settings.resolution.videoBitrate,
    audioBitrate: 128_000,
    videoCodec: 'h264',
    audioOnly: false,
  })
})

test('a size limit lowers the video bitrate that reaches the encoder', () => {
  const limited = toNativeOptions(
    toExportRequest(project, { ...settings, sizeLimitBytes: 1_000_000 }),
    0
  )
  expect(limited.videoBitrate).toBeLessThan(settings.resolution.videoBitrate)
  expect(limited.videoBitrate).toBeGreaterThanOrEqual(250_000)
})

test('a WAV request carries its container and the gain', () => {
  const request = toExportRequest(project, {
    ...settings,
    audioOnly: true,
    audioContainer: 'wav',
  })
  expect(toNativeOptions(request, -3.5)).toMatchObject({
    audioOnly: true,
    audioContainer: 'wav',
    gainDb: -3.5,
  })
})

test('a GIF request carries one delay per frame that adds up to the duration', () => {
  const request = toExportRequest(project, {
    ...settings,
    format: 'gif',
    gif: { width: 320, fps: 15 },
  })
  const options = toNativeOptions(request, 0)
  expect(options.gif).toBe(true)
  expect(options.gifDelays).toHaveLength(30)
  expect(options.gifDelays?.reduce((sum, delay) => sum + delay, 0)).toBe(200)
  expect(options.width).toBe(320)
})

test('the delays of a GIF follow the centisecond rounding', () => {
  expect(gifDelays(1_000_000, 15).slice(0, 3)).toEqual([7, 6, 7])
})

test('the gain brings the mix to the target without passing the ceiling', () => {
  const request = toExportRequest(project, {
    ...settings,
    loudness: 'streaming',
  })
  expect(gainFor(request, { integratedLufs: -20, truePeakDbtp: -10 })).toBe(6)
  expect(gainFor(request, { integratedLufs: -20, truePeakDbtp: -3 })).toBe(2)
  expect(gainFor(request, { integratedLufs: null, truePeakDbtp: null })).toBe(0)
})

test('without a loudness target there is no gain', () => {
  const request = toExportRequest(project, settings)
  expect(gainFor(request, { integratedLufs: -30, truePeakDbtp: -20 })).toBe(0)
})

test('the progress window maps each phase onto its share of the bar', () => {
  const seen: number[] = []
  const window = createProgressWindow((value) => seen.push(value))
  window.use(0, 0.1)
  window.report(1)
  window.use(0.1, 0.9)
  window.report(0.5)
  expect(seen).toEqual([0, 0.1, 0.1, 0.55])
  expect(window.reached()).toBe(0.5)
})
