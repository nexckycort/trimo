import { expect, test } from 'bun:test'
import {
  DEFAULT_SETTINGS,
  decodeSettings,
  encodeSettings,
} from './recorder-settings'

test('saved settings decode back to the same values', () => {
  const settings = {
    ...DEFAULT_SETTINGS,
    facing: 'back' as const,
    timer: 10 as const,
    prompter: { ...DEFAULT_SETTINGS.prompter, script: 'Hola', mirror: true },
  }
  expect(decodeSettings(encodeSettings(settings))).toEqual(settings)
})

test('a damaged file falls back to the defaults', () => {
  expect(decodeSettings('{"facing":')).toBe(DEFAULT_SETTINGS)
})

test('an out-of-range value falls back to the defaults', () => {
  const settings = {
    ...DEFAULT_SETTINGS,
    prompter: { ...DEFAULT_SETTINGS.prompter, speed: 99 },
  }
  expect(decodeSettings(JSON.stringify(settings))).toBe(DEFAULT_SETTINGS)
})
