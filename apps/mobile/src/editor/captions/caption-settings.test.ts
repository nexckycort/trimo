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
        decodeCaptionSettings(
          encodeCaptionSettings({ layout, style, placement: null })
        )
      ).toEqual({ layout, style, placement: null })
    )
  )
})

test('a damaged file falls back to the defaults', () => {
  expect(decodeCaptionSettings('{"layout":')).toBe(DEFAULT_CAPTION_SETTINGS)
})

test('a style this version does not know falls back to the defaults', () => {
  expect(
    decodeCaptionSettings('{"layout":"multiLine","style":"unknown"}')
  ).toBe(DEFAULT_CAPTION_SETTINGS)
})

test('the place the captions were left survives a save', () => {
  const settings = {
    ...DEFAULT_CAPTION_SETTINGS,
    placement: { x: 0.5, y: 0.3, size: 0.07, rotation: -12 },
  }
  expect(decodeCaptionSettings(encodeCaptionSettings(settings))).toEqual(
    settings
  )
})

test('a file saved before the place was remembered has none', () => {
  expect(
    decodeCaptionSettings('{"layout":"multiLine","style":"bold"}')
  ).toEqual({ layout: 'multiLine', style: 'bold', placement: null })
})
