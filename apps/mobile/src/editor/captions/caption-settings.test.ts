import { expect, test } from 'bun:test'
import { CAPTION_LAYOUT_IDS, CAPTION_STYLE_IDS } from '@trimo/core'
import {
  DEFAULT_CAPTION_SETTINGS,
  decodeCaptionSettings,
  encodeCaptionSettings,
} from './caption-settings'

test('every layout and style survives a save', () => {
  CAPTION_LAYOUT_IDS.forEach((layout) =>
    CAPTION_STYLE_IDS.forEach((style) =>
      expect(
        decodeCaptionSettings(encodeCaptionSettings({ layout, style }))
      ).toEqual({ layout, style })
    )
  )
})

test('a damaged file falls back to the defaults', () => {
  expect(decodeCaptionSettings('{"layout":')).toBe(DEFAULT_CAPTION_SETTINGS)
})

test('a style this version does not know falls back to the defaults', () => {
  expect(decodeCaptionSettings('{"layout":"multiLine","style":"neon"}')).toBe(
    DEFAULT_CAPTION_SETTINGS
  )
})
