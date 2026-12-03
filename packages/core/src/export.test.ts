import { describe, expect, test } from 'bun:test'
import {
  AUDIO_BITRATE,
  defaultExportResolution,
  estimateExportBytes,
  exportResolutions,
  toExportRequest,
} from './export.ts'
import { imageAsset, projectWith, videoAsset } from './fixtures.test-support.ts'
import type { Asset } from './project.ts'

const sized = (asset: Asset, width: number, height: number): Asset => ({
  ...asset,
  width,
  height,
})

describe('exportResolutions', () => {
  test('offers sizes up to the largest source, keeping the canvas aspect', () => {
    const resolutions = exportResolutions(
      projectWith(videoAsset('a', 1_000_000))
    )

    expect(
      resolutions.map((resolution) => [
        resolution.label,
        resolution.width,
        resolution.height,
      ])
    ).toEqual([
      ['480p', 854, 480],
      ['720p', 1280, 720],
      ['1080p', 1920, 1080],
    ])
  })

  test('offers 4K when a source is 4K', () => {
    const project = projectWith(
      videoAsset('a', 1_000_000),
      sized(videoAsset('b', 1_000_000), 3840, 2160)
    )

    expect(exportResolutions(project).at(-1)).toMatchObject({
      label: '4K',
      width: 3840,
      height: 2160,
    })
  })

  test('a portrait canvas keeps its short side as the width', () => {
    const base = projectWith(videoAsset('a', 1_000_000))
    const project = { ...base, canvas: { width: 1080, height: 1920, fps: 30 } }

    expect(exportResolutions(project)[0]).toMatchObject({
      width: 480,
      height: 854,
    })
  })

  test('dimensions are always even', () => {
    const base = projectWith(sized(videoAsset('a', 1_000_000), 1000, 1000))
    const project = { ...base, canvas: { width: 1000, height: 1777, fps: 30 } }

    expect(
      exportResolutions(project).every(
        (resolution) =>
          resolution.width % 2 === 0 && resolution.height % 2 === 0
      )
    ).toBe(true)
  })

  test('a tiny source still gets one option', () => {
    const project = projectWith(sized(videoAsset('a', 1_000_000), 320, 240))

    expect(
      exportResolutions(project).map((resolution) => resolution.label)
    ).toEqual(['480p'])
  })

  test('without sources the canvas sets the limit', () => {
    expect(
      exportResolutions(projectWith()).map((resolution) => resolution.label)
    ).toEqual(['480p', '720p', '1080p'])
  })

  test('images count as sources', () => {
    expect(exportResolutions(projectWith(imageAsset('a'))).at(-1)?.label).toBe(
      '1080p'
    )
  })
})

describe('defaultExportResolution', () => {
  test('prefers 1080p', () => {
    const project = projectWith(sized(videoAsset('a', 1_000_000), 3840, 2160))

    expect(defaultExportResolution(exportResolutions(project)).label).toBe(
      '1080p'
    )
  })

  test('falls back to the largest offered size', () => {
    const project = projectWith(sized(videoAsset('a', 1_000_000), 1280, 720))

    expect(defaultExportResolution(exportResolutions(project)).label).toBe(
      '720p'
    )
  })
})

describe('toExportRequest', () => {
  test('reads original media and carries the output settings', () => {
    const project = projectWith(videoAsset('a', 1_000_000))
    const resolution = defaultExportResolution(exportResolutions(project))

    const request = toExportRequest(project, resolution)

    expect(request.timeline.segments[0]?.uri).toBe('file:///media/a.mp4')
    expect(request.options).toEqual({
      width: 1920,
      height: 1080,
      fps: 30,
      videoBitrate: resolution.videoBitrate,
      audioBitrate: AUDIO_BITRATE,
    })
  })
})

describe('estimateExportBytes', () => {
  test('grows with the duration and the bitrate', () => {
    const project = projectWith(videoAsset('a', 8_000_000))
    const resolution = exportResolutions(project)[0]

    expect(estimateExportBytes(project, resolution)).toBe(
      resolution.videoBitrate + AUDIO_BITRATE
    )
  })
})
