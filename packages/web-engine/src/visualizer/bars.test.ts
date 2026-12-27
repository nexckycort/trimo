import { expect, test } from 'bun:test'
import { barRects, spectrumLevels, waveformLevels } from './bars.ts'
import { createSpectrum, FFT_SIZE } from './fft.ts'
import { planVisualizer, visualizerKey } from './style.ts'

test('a low tone lights the low bands and not the high ones', () => {
  const rate = 48_000
  const samples = Float32Array.from(
    { length: FFT_SIZE },
    (_, index) => 0.8 * Math.sin((2 * Math.PI * 440 * index) / rate)
  )
  const levels = spectrumLevels(
    createSpectrum()(samples, 0),
    rate,
    32,
    new Float32Array(32)
  )
  const loudest = levels.indexOf(Math.max(...levels))
  expect(loudest).toBe(12)
  expect(levels[31]).toBe(0)
  expect(Math.max(...levels)).toBeGreaterThan(0.6)
})

test('levels fall off gradually instead of dropping at once', () => {
  const quiet = spectrumLevels(
    new Float32Array(FFT_SIZE / 2),
    48_000,
    4,
    new Float32Array([1, 1, 1, 1])
  )
  expect(quiet[0]).toBeCloseTo(0.82)
})

test('waveform columns follow the loudest sample and silence pads to zero', () => {
  const samples = new Float32Array([0, 0.25, 0, 0, -1, 0, 0, 0])
  expect(Array.from(waveformLevels(samples, 0, 8, 2))).toEqual([0.5, 1])
  expect(Array.from(waveformLevels(samples, 6, 8, 2))).toEqual([0, 0])
})

test('bars sit on even pixels inside the frame so 4:2:0 chroma stays pure', () => {
  const rects = barRects(new Float32Array([0, 0.5, 1]), 'spectrum', 640, 360)
  expect(rects).toHaveLength(3)
  for (const bar of rects) {
    expect([bar.x, bar.y, bar.width, bar.height].map((n) => n % 2)).toEqual([
      0, 0, 0, 0,
    ])
    expect(bar.x).toBeGreaterThanOrEqual(0)
    expect(bar.x + bar.width).toBeLessThanOrEqual(640)
    expect(bar.y).toBeGreaterThanOrEqual(0)
    expect(bar.y + bar.height).toBeLessThanOrEqual(360)
  }
  const wave = barRects(new Float32Array([1]), 'waveform', 640, 360)[0]!
  expect(wave.y * 2 + wave.height).toBeGreaterThanOrEqual(359)
})

test('the key color never matches the foreground and the plan name is stable', () => {
  expect(visualizerKey('#ffb454')).toBe('#00ff00')
  expect(visualizerKey('#00ff00')).toBe('#ff00ff')
  expect(
    planVisualizer(
      { assetId: 'a', inUs: 0, outUs: 1_000_000 },
      { mode: 'spectrum', color: '#ffb454', fps: 30 }
    ).uri
  ).toBe('media/viz-a-0-1000000-spectrum-ffb454-30.mp4')
})
