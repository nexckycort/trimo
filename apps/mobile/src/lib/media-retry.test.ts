import { expect, test } from 'bun:test'
import {
  frameProcessingMayBenefitFromDownscaling,
  proxyTargetLost,
  recordingNotReady,
  retryMedia,
} from './media-retry'

test('a recording can finish writing its video track before the second probe', async () => {
  let attempts = 0
  expect(
    await retryMedia(async () => {
      if (++attempts === 1)
        throw new Error(
          "probeVideo failed → Caused by: 'clip.mov' has no video track"
        )
      return 42
    }, recordingNotReady)
  ).toBe(42)
  expect(attempts).toBe(2)
})

test('a lost proxy target gets one retry and persistent errors remain visible', async () => {
  let attempts = 0
  await expect(
    retryMedia(async () => {
      attempts++
      throw new Error('Cannot move the proxy for abc')
    }, proxyTargetLost)
  ).rejects.toThrow('Cannot move')
  expect(attempts).toBe(2)
})

test('codec failures do not retry as file races', () => {
  expect(proxyTargetLost('Invalid Nal units')).toBe(false)
  expect(recordingNotReady('permission denied')).toBe(false)
  expect(
    frameProcessingMayBenefitFromDownscaling('Video frame processing error')
  ).toBe(true)
  expect(
    frameProcessingMayBenefitFromDownscaling('glError: error code: 0x506')
  ).toBe(true)
  expect(frameProcessingMayBenefitFromDownscaling('Disk Full')).toBe(false)
})

test('slow camera finalization can take several probes without retrying unrelated errors', async () => {
  let calls = 0
  const value = await retryMedia(
    async () => {
      if (++calls < 4) throw new Error('recording has no video track')
      return 'ready'
    },
    recordingNotReady,
    [0, 0, 0]
  )
  expect(value).toBe('ready')
  expect(calls).toBe(4)
  await expect(
    retryMedia(
      async () => {
        calls++
        throw new Error('permission denied')
      },
      recordingNotReady,
      [0, 0, 0]
    )
  ).rejects.toThrow('permission denied')
  expect(calls).toBe(5)
})

test('downscaling cannot supply a missing shader extension', () => {
  expect(
    frameProcessingMayBenefitFromDownscaling(
      "Video frame processing error → Caused by: ERROR: 0:35: 'GL_EXT_YUV_target' : extension is not supported"
    )
  ).toBe(false)
})
