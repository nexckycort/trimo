import { describe, expect, test } from 'bun:test'
import {
  captionProblemOf,
  defaultLocale,
  localeLabel,
  localeOptions,
} from './caption-locales'

const NAMES = { en: 'English', es: 'Spanish' }

describe('localeOptions', () => {
  test('lists installed languages first, the device language leading each group', () => {
    const options = localeOptions(
      {
        available: true,
        installed: ['en-US', 'es-ES', 'de-DE'],
        downloadable: ['fr-FR', 'es-MX', 'es-ES'],
      },
      ['es-MX', 'en-US']
    )

    expect(options).toEqual([
      { tag: 'es-ES', installed: true },
      { tag: 'en-US', installed: true },
      { tag: 'de-DE', installed: true },
      { tag: 'es-MX', installed: false },
      { tag: 'fr-FR', installed: false },
    ])
  })

  test('normalises underscores from iOS identifiers', () => {
    expect(
      localeOptions(
        { available: true, installed: ['es_ES'], downloadable: [] },
        []
      )
    ).toEqual([{ tag: 'es-ES', installed: true }])
  })

  test('when the system cannot list its languages, offers the device language, Spanish and English', () => {
    expect(
      localeOptions({ available: true, installed: [], downloadable: [] }, [
        'pt-BR',
      ]).map((option) => option.tag)
    ).toEqual(['pt-BR', 'es-ES', 'en-US'])
  })
})

describe('defaultLocale', () => {
  const options = [
    { tag: 'en-US', installed: true },
    { tag: 'es-ES', installed: true },
  ]

  test('prefers the exact device locale', () => {
    expect(defaultLocale(options, ['en-US'])).toBe('en-US')
  })

  test('falls back to the same language in another region', () => {
    expect(defaultLocale(options, ['es-MX'])).toBe('es-ES')
  })

  test('otherwise picks the first option, or nothing', () => {
    expect(defaultLocale(options, ['ja-JP'])).toBe('en-US')
    expect(defaultLocale([], ['ja-JP'])).toBeNull()
  })
})

describe('localeLabel', () => {
  test('names the language and shows the region', () => {
    expect(localeLabel('es-MX', NAMES)).toBe('Spanish (MX)')
    expect(localeLabel('en', NAMES)).toBe('English')
  })

  test('an unknown language shows its code', () => {
    expect(localeLabel('ja-JP', NAMES)).toBe('ja (JP)')
  })
})

describe('captionProblemOf', () => {
  test('maps engine error codes to what the user is told', () => {
    expect(captionProblemOf({ code: 'ERR_CAPTIONS_PERMISSION' })).toBe(
      'permission'
    )
    expect(captionProblemOf({ code: 'ERR_CAPTIONS_LANGUAGE' })).toBe('language')
    expect(captionProblemOf({ code: 'ERR_CAPTIONS_UNAVAILABLE' })).toBe(
      'unavailable'
    )
    expect(captionProblemOf(new Error('boom'))).toBe('failed')
  })

  test('a cancellation is not a problem', () => {
    expect(captionProblemOf({ code: 'ERR_CAPTIONS_CANCELLED' })).toBeNull()
  })
})
