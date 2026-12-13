import { expect, test } from 'bun:test'
import {
  enabledExportFormats,
  withEnabledFormat,
} from './export-formats-enabled.ts'

const ALL = { gif: true, audio: true, fcpxml: true }

test('offers every format while all flags are on', () => {
  expect(enabledExportFormats(ALL)).toEqual(['video', 'gif', 'audio', 'fcpxml'])
})

test('always keeps video and drops the formats turned off', () => {
  expect(
    enabledExportFormats({ gif: false, audio: true, fcpxml: false })
  ).toEqual(['video', 'audio'])
  expect(
    enabledExportFormats({ gif: false, audio: false, fcpxml: false })
  ).toEqual(['video'])
})

test('falls back to video when the saved format was turned off', () => {
  const preference = { format: 'gif' as const, gifFps: 12 }
  expect(withEnabledFormat(preference, ['video', 'audio'])).toEqual({
    format: 'video',
    gifFps: 12,
  })
})

test('keeps the preference when its format is still offered', () => {
  const preference = { format: 'audio' as const }
  expect(withEnabledFormat(preference, ['video', 'audio'])).toBe(preference)
  const empty = {}
  expect(withEnabledFormat(empty, ['video'])).toBe(empty)
})
