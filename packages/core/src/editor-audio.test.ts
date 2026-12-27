import { expect, test } from 'bun:test'
import { addAudioClip } from './audio.ts'
import {
  addBeatMarkers,
  audioClipToAnalyze,
  estimateMix,
  mixFormatters,
} from './editor-audio.ts'
import { audioAsset, projectWith, videoAsset } from './fixtures.test-support.ts'

test('normalization is the export gain with true-peak headroom, not a promise of hitting the target', () => {
  const mix = { integratedLufs: -20, truePeakDbtp: -3, loudnessRangeLu: null }
  expect(estimateMix(mix, 'streaming')).toEqual({
    integratedLufs: -18,
    truePeakDbtp: -1,
    gainDb: 2,
    limitedByPeak: true,
  })
  expect(estimateMix(mix, 'broadcast')).toEqual({
    integratedLufs: -23,
    truePeakDbtp: -6,
    gainDb: -3,
    limitedByPeak: false,
  })
  expect(estimateMix(mix, 'off').gainDb).toBe(0)
})

test('mix levels use the supplied locale and timecodes truncate to centiseconds', () => {
  const format = mixFormatters('es-ES')
  expect(format.level(null, 'LUFS')).toBe('—')
  expect(format.level(1.5, 'dB', true)).toBe('+1,5 dB')
  expect(format.level(0, 'dB', true)).toBe('0,0 dB')
  expect(format.timecode(62_039_999)).toBe('1:02.03')
})

test('beat selection prefers the last overlapping clip and falls back to the first', () => {
  const project = projectWith(videoAsset('v', 10_000_000))
  expect(audioClipToAnalyze(project, 0)).toBeUndefined()
  const song = addAudioClip(project, audioAsset('a', 4_000_000), 'song', 0)
  const mix = addAudioClip(song, audioAsset('b', 1_000_000), 'beat', 500_000)
  expect(audioClipToAnalyze(mix, 500_000)?.id).toBe('beat')
  expect(audioClipToAnalyze(mix, 1_500_000)?.id).toBe('song')
  expect(audioClipToAnalyze(mix, 8_000_000)?.id).toBe('song')
})

test('beats use the current clip position and ignore removed clips', () => {
  const project = projectWith(videoAsset('v', 10_000_000))
  const song = addAudioClip(
    project,
    audioAsset('a', 4_000_000),
    'song',
    2_000_000
  )
  const apply = (current: typeof project) =>
    addBeatMarkers(current, 'song', [500_000, 4_000_000], () => 'marker')
  expect(apply(song).markers).toEqual([{ id: 'marker', timeUs: 2_500_000 }])
  expect(apply(project)).toBe(project)
})
