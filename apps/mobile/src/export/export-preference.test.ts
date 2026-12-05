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
