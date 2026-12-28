import { describe, expect, test } from 'bun:test'
import { speechFileName } from '@trimo/core'
import { referenceOf } from '@/lib/orphan-files'
import { speechSettings } from './speech-settings'

describe('speechSettings', () => {
  test('keeps captions and cuts apart on Android, where their last words end differently', () => {
    const android = { OS: 'android', Version: 36 }
    expect(speechSettings(android, 'es-CO', 'captions')).not.toBe(
      speechSettings(android, 'es-CO', 'transcript')
    )
  })

  test('shares the words between captions and cuts on iOS', () => {
    const ios = { OS: 'ios', Version: '26.1' }
    expect(speechSettings(ios, 'es-CO', 'captions')).toBe(
      speechSettings(ios, 'es-CO', 'transcript')
    )
  })

  test('a new system version or language is another recognizer', () => {
    const settings = [
      speechSettings({ OS: 'ios', Version: '26.1' }, 'es-CO', 'captions'),
      speechSettings({ OS: 'ios', Version: '26.2' }, 'es-CO', 'captions'),
      speechSettings({ OS: 'ios', Version: '26.1' }, 'en-US', 'captions'),
    ]
    expect(new Set(settings).size).toBe(3)
  })
})

test('the storage sweep ties saved words to their media', () => {
  const id = '3f0c1f9e-7a51-4a4e-9a3e-0d6f1b2c3d4e'
  expect(referenceOf(`proxies/${speechFileName(id)}`)).toBe(id)
})
