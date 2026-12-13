import { expect, test } from 'bun:test'
import {
  createProject,
  EXPORT_FORMATS,
  exportFrameRates,
  exportResolutions,
  GIF_FRAME_RATES,
  GIF_WIDTHS,
  LOUDNESS_TARGETS,
  MAX_AUDIO_TRACKS,
  MAX_SPEED,
  MAX_TEXT_SIZE,
  MAX_TRANSITION_US,
  MIN_SPEED,
  MIN_TEXT_SIZE,
} from '@trimo/core'
import { CODECS } from '@/export/export-settings'
import { getCapabilities, hasGpuAdapter } from './capabilities'

const project = createProject({ id: 'project', name: 'Project', now: 0 })

test('reports actual fonts, stickers and editing limits', () =>
  getCapabilities(
    true,
    ['System', 'Poppins-Bold'],
    ['heart', 'star'],
    project
  ).then((result) =>
    expect(result).toEqual({
      dryRun: true,
      mediaAnalysis: {
        maxRangeUs: 300_000_000,
        features: [
          'silence',
          'beats',
          'audioLevels',
          'loudness',
          'shots',
          'transcription',
        ],
      },
      preview: {
        contactSheetFrames: 24,
        socialLayouts: ['tiktok', 'reels', 'shorts'],
      },
      fonts: ['System', 'Poppins-Bold'],
      stickers: ['heart', 'star'],
      export: {
        resolutions: exportResolutions(project).map(
          ({ label, shortSide, width, height }) => ({
            label,
            shortSide,
            width,
            height,
          })
        ),
        frameRates: exportFrameRates(project, 0),
        codecs: [...CODECS],
        audioOnly: false,
        formats: [...EXPORT_FORMATS],
        audioContainers: ['m4a', 'wav'],
        loudnessTargets: [...LOUDNESS_TARGETS],
        gif: { widths: [...GIF_WIDTHS], frameRates: [...GIF_FRAME_RATES] },
        subtitleFormats: ['srt', 'vtt', 'both'],
      },
      gpu: true,
      limits: {
        speed: { min: MIN_SPEED, max: MAX_SPEED },
        textSize: { min: MIN_TEXT_SIZE, max: MAX_TEXT_SIZE },
        transitionUs: MAX_TRANSITION_US,
        audioTracks: MAX_AUDIO_TRACKS,
      },
    })
  ))

test('returns null export options without an open project', async () => {
  expect(await getCapabilities(false, [], [], null)).toMatchObject({
    export: null,
    gpu: false,
  })
})

test('reports GPU adapter availability rather than WebGPU API presence', async () => {
  expect(await hasGpuAdapter(undefined)).toBe(false)
  expect(await hasGpuAdapter({ requestAdapter: async () => null })).toBe(false)
  expect(await hasGpuAdapter({ requestAdapter: async () => ({}) })).toBe(true)
  expect(
    await hasGpuAdapter({
      requestAdapter: async () => Promise.reject('blocked'),
    })
  ).toBe(false)
})
