import { describe, expect, test } from 'bun:test'
import { hasGpuAdapter, unsupportedReason } from './unsupported-reason'

const chromium = {
  SharedArrayBuffer,
  crossOriginIsolated: true,
  navigator: { gpu: {} },
  AudioDecoder: {},
  AudioEncoder: {},
  VideoDecoder: {},
  VideoEncoder: {},
}

describe('unsupportedReason', () => {
  test('isolation alone does not guarantee shared memory', () => {
    const scope = { ...chromium, SharedArrayBuffer: undefined }
    expect(unsupportedReason(scope)).toBe('isolation')
  })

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

describe('hasGpuAdapter', () => {
  test('an adapter resolves to supported', async () => {
    const navigator = { gpu: { requestAdapter: async () => ({}) } }
    expect(await hasGpuAdapter({ navigator })).toBe(true)
  })

  test('a null adapter is unsupported, as in Brave without WebGPU access', async () => {
    const navigator = { gpu: { requestAdapter: async () => null } }
    expect(await hasGpuAdapter({ navigator })).toBe(false)
  })

  test('a rejected probe is unsupported', async () => {
    const navigator = {
      gpu: { requestAdapter: async () => Promise.reject(new Error('x')) },
    }
    expect(await hasGpuAdapter({ navigator })).toBe(false)
  })
})
