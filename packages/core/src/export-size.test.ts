import { describe, expect, test } from 'bun:test'
import {
  containerOverheadBytes,
  MIN_VIDEO_BITRATE,
  megabytesToBytes,
  minimumSizeBytes,
  sizeBudget,
  wavBytes,
} from './export-size.ts'

const budget = (megabytes: number, seconds: number, audioBitrate = 128_000) =>
  sizeBudget({
    limitBytes: megabytesToBytes(megabytes),
    durationUs: seconds * 1_000_000,
    fps: 30,
    audioBitrate,
  })

describe('sizeBudget', () => {
  test('leaves the target size for video once audio and the container are paid for', () => {
    const result = budget(10, 60)
    const bytes =
      ((result.videoBitrate + result.audioBitrate) * 60) / 8 +
      containerOverheadBytes(60_000_000, 30)
    expect(result.fits).toBe(true)
    expect(result.audioBitrate).toBe(128_000)
    expect(bytes).toBeLessThanOrEqual(10_000_000 * 0.95 + 1)
    expect(bytes).toBeGreaterThan(10_000_000 * 0.95 - 1000)
  })

  test('a longer video gets a lower bitrate for the same size', () => {
    expect(budget(10, 120).videoBitrate).toBeLessThan(
      budget(10, 60).videoBitrate
    )
  })

  test('drops the audio bitrate when it would take too much of a tight budget', () => {
    const result = budget(1.5, 30)
    expect(result.audioBitrate).toBe(64_000)
    expect(result.fits).toBe(true)
  })

  test('reports a target that cannot be reached and keeps the minimum bitrate', () => {
    const result = budget(0.25, 600)
    expect(result.fits).toBe(false)
    expect(result.videoBitrate).toBe(MIN_VIDEO_BITRATE)
  })

  test('a very short clip does not divide by zero', () => {
    const result = budget(10, 0.001)
    expect(result.fits).toBe(true)
    expect(Number.isFinite(result.videoBitrate)).toBe(true)
  })
})

test('the container overhead grows with the duration and the frame rate', () => {
  expect(containerOverheadBytes(10_000_000, 60)).toBeGreaterThan(
    containerOverheadBytes(10_000_000, 30)
  )
  expect(containerOverheadBytes(20_000_000, 30)).toBeGreaterThan(
    containerOverheadBytes(10_000_000, 30)
  )
})

test('a WAV mix is the header plus 16-bit stereo at 48 kHz', () => {
  expect(wavBytes(1_000_000)).toBe(44 + 48_000 * 4)
  expect(wavBytes(0)).toBe(44 + 4)
})

test('the smallest file is what the minimum bitrates need, plus the margin', () => {
  const minimum = minimumSizeBytes(60_000_000, 30)
  const result = sizeBudget({
    limitBytes: minimum,
    durationUs: 60_000_000,
    fps: 30,
    audioBitrate: 128_000,
  })
  expect(result.fits).toBe(true)
  expect(
    sizeBudget({
      limitBytes: Math.floor(minimum * 0.9),
      durationUs: 60_000_000,
      fps: 30,
      audioBitrate: 128_000,
    }).fits
  ).toBe(false)
})
