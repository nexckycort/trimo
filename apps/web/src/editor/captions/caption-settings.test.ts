import { describe, expect, test } from 'bun:test'
import {
  decodeCaptionSettings,
  defaultCaptionSettings,
} from './caption-settings'

describe('caption settings', () => {
  test('defaults the language to the browser one', () => {
    expect(defaultCaptionSettings('es-CO').language).toBe('es')
    expect(defaultCaptionSettings('en-US').language).toBe('en')
    expect(defaultCaptionSettings('fr-FR').language).toBe('fr')
    expect(defaultCaptionSettings('ja-JP').language).toBe('auto')
  })

  test('reads saved settings and falls back on anything else', () => {
    const fallback = defaultCaptionSettings('en')
    const saved = {
      layout: 'multiLine',
      style: 'bold',
      language: 'auto',
      placement: { x: 0.5, y: 0.7, size: 0.05, rotation: 0 },
    } as const
    expect(decodeCaptionSettings(JSON.stringify(saved), fallback)).toEqual(
      saved
    )
    expect(decodeCaptionSettings(null, fallback)).toBe(fallback)
    expect(decodeCaptionSettings('{"layout":"wide"}', fallback)).toBe(fallback)
    expect(decodeCaptionSettings('not json', fallback)).toBe(fallback)
  })
})
