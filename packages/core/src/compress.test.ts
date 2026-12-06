import { describe, expect, test } from 'bun:test'
import {
  BYTES_PER_MEGABYTE,
  type CompressSource,
  compressPlan,
  type CompressTarget,
  EMAIL_MEGABYTES,
  MIN_VIDEO_BITRATE,
} from './compress.ts'

const phoneVideo: CompressSource = {
  durationUs: 60_000_000,
  width: 1080,
  height: 1920,
  bytes: 120 * BYTES_PER_MEGABYTE,
}

const target = (patch: Partial<CompressTarget>): CompressTarget => ({
  preset: 'high',
  megabytes: 10,
  hevc: true,
  maxFrameRate: 30,
  ...patch,
})

describe('compressPlan', () => {
  test('sends WhatsApp videos as 720p H.264 even when HEVC is available', () => {
    const plan = compressPlan(phoneVideo, target({ preset: 'whatsapp' }))
    expect(plan.options).toMatchObject({
      width: 720,
      height: 1280,
      videoCodec: 'h264',
      fps: 30,
    })
  })

  test('keeps 1080p with HEVC for high quality', () => {
    const plan = compressPlan(phoneVideo, target({ preset: 'high' }))
    expect(plan.options).toMatchObject({
      width: 1080,
      height: 1920,
      videoCodec: 'hevc',
    })
    expect(plan.estimatedBytes).toBeLessThan(phoneVideo.bytes)
  })

  test('keeps 60 fps for high quality only when the source has it', () => {
    expect(
      compressPlan(phoneVideo, target({ preset: 'high', maxFrameRate: 60 }))
        .options.fps
    ).toBe(60)
    expect(
      compressPlan(phoneVideo, target({ preset: 'size', maxFrameRate: 60 }))
        .options.fps
    ).toBe(30)
  })

  test('fits a size target and lowers the resolution for small targets', () => {
    const roomy = compressPlan(
      phoneVideo,
      target({ preset: 'size', megabytes: 50 })
    )
    expect(roomy.fitsTarget).toBe(true)
    expect(roomy.estimatedBytes).toBeLessThanOrEqual(50 * BYTES_PER_MEGABYTE)
    expect(roomy.options.width).toBe(1080)

    const tight = compressPlan(
      phoneVideo,
      target({ preset: 'size', megabytes: 8, hevc: false })
    )
    expect(tight.fitsTarget).toBe(true)
    expect(tight.options.width).toBe(480)
  })

  test('fits the email limit', () => {
    const plan = compressPlan(phoneVideo, target({ preset: 'email' }))
    expect(plan.estimatedBytes).toBeLessThanOrEqual(
      EMAIL_MEGABYTES * BYTES_PER_MEGABYTE
    )
  })

  test('reports a target that a long video cannot reach', () => {
    const plan = compressPlan(
      { ...phoneVideo, durationUs: 600_000_000 },
      target({ preset: 'size', megabytes: 5 })
    )
    expect(plan.options.videoBitrate).toBe(MIN_VIDEO_BITRATE)
    expect(plan.fitsTarget).toBe(false)
  })

  test('never makes the file bigger than the source', () => {
    const light = { ...phoneVideo, bytes: 6 * BYTES_PER_MEGABYTE }
    const plan = compressPlan(light, target({ preset: 'high' }))
    expect(plan.estimatedBytes).toBeLessThan(light.bytes)
  })

  test('keeps the original when the encode would weigh more', () => {
    const tiny = { ...phoneVideo, durationUs: 1_500_000, bytes: 47_000 }
    const plan = compressPlan(tiny, target({ preset: 'whatsapp' }))
    expect(plan.estimatedBytes).toBeGreaterThan(tiny.bytes)
    expect(plan.keepsOriginal).toBe(true)
    expect(compressPlan(phoneVideo, target({})).keepsOriginal).toBe(false)
  })

  test('never upscales a small source', () => {
    const plan = compressPlan(
      { ...phoneVideo, width: 640, height: 360 },
      target({ preset: 'whatsapp' })
    )
    expect(plan.options).toMatchObject({ width: 640, height: 360 })
  })
})
