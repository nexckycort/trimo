import { expect, test } from 'bun:test'
import {
  createProject,
  defaultExportSettings,
  estimateExportBytes,
  insertClips,
  toExportRequest,
} from '@trimo/core'
import { remainingSeconds } from './export-time'

const project = insertClips(
  createProject({ id: 'project', name: 'Project', now: 0 }),
  [
    {
      clipId: 'clip',
      asset: {
        id: 'asset',
        kind: 'video',
        uri: 'media/asset.mp4',
        durationUs: 2_000_000,
        width: 1920,
        height: 1080,
      },
    },
  ],
  0
)
const defaults = defaultExportSettings(project)

test('export options use the project aspect ratio and original media', () => {
  const request = toExportRequest(project, {
    ...defaults,
    fps: 60,
    codec: 'hevc',
    quality: 'higher',
  })
  expect(request.timeline.segments[0]?.uri).toBe('media/asset.mp4')
  expect(request.options).toEqual({
    width: defaults.resolution.width,
    height: defaults.resolution.height,
    fps: 60,
    videoCodec: 'hevc',
    videoBitrate: 14_400_000,
    audioBitrate: 128_000,
    audioOnly: false,
  })
})

test('size estimates use duration and the selected audio and video bitrates', () => {
  expect(estimateExportBytes(project, defaults)).toBe(2_532_000)
  expect(estimateExportBytes(project, { ...defaults, audioOnly: true })).toBe(
    32_000
  )
})

test('remaining time is unknown before progress and zero on completion', () => {
  expect(remainingSeconds(8, 0)).toBeNull()
  expect(remainingSeconds(8, 0.25)).toBe(24)
  expect(remainingSeconds(8, 0.75)).toBe(3)
  expect(remainingSeconds(8, 1)).toBe(0)
})
