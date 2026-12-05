import { describe, expect, test } from 'bun:test'
import { unsupportedReason } from './unsupported-reason'

const chromium = {
  crossOriginIsolated: true,
  navigator: { gpu: {} },
  AudioDecoder: {},
  AudioEncoder: {},
  VideoDecoder: {},
  VideoEncoder: {},
}

describe('unsupportedReason', () => {
  test('an isolated Chromium page is supported', () => {
    expect(unsupportedReason(chromium)).toBeUndefined()
  })

  test('a browser without WebCodecs is unsupported', () => {
    const withoutEncoder = {
      crossOriginIsolated: true,
      navigator: { gpu: {} },
      AudioDecoder: {},
      AudioEncoder: {},
      VideoDecoder: {},
    }
    expect(unsupportedReason(withoutEncoder)).toBe('browser')
  })

  test('a browser without audio encoding is unsupported', () => {
    const withoutAudioEncoder = {
      crossOriginIsolated: true,
      navigator: { gpu: {} },
      AudioDecoder: {},
      VideoDecoder: {},
      VideoEncoder: {},
    }
    expect(unsupportedReason(withoutAudioEncoder)).toBe('browser')
  })

  test('a browser without WebGPU is unsupported', () => {
    expect(unsupportedReason({ ...chromium, navigator: {} })).toBe('browser')
  })

  test('a page without cross-origin isolation cannot start', () => {
    expect(unsupportedReason({ ...chromium, crossOriginIsolated: false })).toBe(
      'isolation'
    )
  })
})
