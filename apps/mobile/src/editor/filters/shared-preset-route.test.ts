import { describe, expect, test } from 'bun:test'
import { sharedPresetPath } from './shared-preset-route'

describe('sharedPresetPath', () => {
  test('opens the import sheet for a shared link', () => {
    expect(sharedPresetPath('https://trimo.nyv.app/f/#abc_-1')).toBe(
      '/filter?d=abc_-1'
    )
    expect(sharedPresetPath('https://trimo.nyv.app/f#abc_-1')).toBe(
      '/filter?d=abc_-1'
    )
    expect(sharedPresetPath('https://trimo.nyv.app/f/?d=abc_-1')).toBe(
      '/filter?d=abc_-1'
    )
  })

  test('opens the sheet without a code so it can say the link is broken', () => {
    expect(sharedPresetPath('https://trimo.nyv.app/f/')).toBe('/filter')
  })

  test('leaves every other link alone', () => {
    expect(sharedPresetPath('https://trimo.nyv.app/')).toBeNull()
    expect(sharedPresetPath('https://trimo.nyv.app/fotos#abc')).toBeNull()
    expect(sharedPresetPath('https://example.com/f/#abc')).toBeNull()
    expect(sharedPresetPath('trimo://filter?d=abc')).toBeNull()
    expect(sharedPresetPath('content://media/external/file/12')).toBeNull()
  })
})
