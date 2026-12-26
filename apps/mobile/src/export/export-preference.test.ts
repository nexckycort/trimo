import { expect, test } from 'bun:test'
import {
  decodeExportPreference,
  encodeExportPreference,
  NO_PREFERENCE,
} from './export-preference'

test('a saved preference decodes back to the same values', () => {
  const preference = {
    shortSide: 720,
    fps: 24,
    codec: 'hevc',
    quality: 'higher',
  } as const
  expect(decodeExportPreference(encodeExportPreference(preference))).toEqual(
    preference
  )
})

test('only what was chosen is saved', () => {
  expect(
    decodeExportPreference(encodeExportPreference({ shortSide: 720 }))
  ).toEqual({ shortSide: 720 })
})

test('a damaged file falls back to no preference', () => {
  expect(decodeExportPreference('{"shortSide":')).toBe(NO_PREFERENCE)
})

test('an unknown codec falls back to no preference', () => {
  expect(decodeExportPreference('{"codec":"av1"}')).toBe(NO_PREFERENCE)
})

test('the format, loudness, size limit, subtitles and GIF choices are kept', () => {
  const preference = {
    format: 'gif',
    audioContainer: 'wav',
    loudness: 'podcast',
    sizeLimitMegabytes: 10,
    subtitles: ['srt', 'vtt'],
    gifWidth: 320,
    gifFps: 10,
  } as const
  expect(decodeExportPreference(encodeExportPreference(preference))).toEqual(
    preference
  )
})

test('no size limit is kept as null', () => {
  expect(
    decodeExportPreference(encodeExportPreference({ sizeLimitMegabytes: null }))
  ).toEqual({ sizeLimitMegabytes: null })
})

test('an unknown format or loudness falls back to no preference', () => {
  expect(decodeExportPreference('{"format":"mkv"}')).toBe(NO_PREFERENCE)
  expect(decodeExportPreference('{"loudness":"loud"}')).toBe(NO_PREFERENCE)
})

test('the watermark, its corner and the ending are kept', () => {
  const preference = {
    watermark: true,
    watermarkSide: 'left',
    watermarkEdge: 'top',
    outro: true,
  } as const
  expect(decodeExportPreference(encodeExportPreference(preference))).toEqual(
    preference
  )
})
