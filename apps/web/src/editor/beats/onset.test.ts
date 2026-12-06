import { expect, test } from 'bun:test'
import { createOnsetDetector } from './onset'

test('detects transients across PCM chunks after the warm-up and respects the beat gap', () => {
  const rate = 10_000
  const pcm = new Float32Array(rate * 2 * 2)
  for (const seconds of [0.2, 0.6, 0.8, 1.2, 1.6])
    pcm.fill(0.5, seconds * rate * 2, (seconds + 0.01) * rate * 2)
  const detector = createOnsetDetector()
  for (let offset = 0; offset < pcm.length; offset += 514)
    detector.add(
      pcm.subarray(offset, offset + 514),
      2,
      rate,
      2_000_000 + offset * 50
    )
  expect(detector.beatsUs).toEqual([2_600_000, 3_200_000, 3_600_000])
})

test('detects stereo transients even when channels have opposite phase', () => {
  const detector = createOnsetDetector()
  const pcm = new Float32Array(20_000)
  for (let i = 14_000; i < pcm.length; i += 2) {
    pcm[i] = 0.5
    pcm[i + 1] = -0.5
  }
  detector.add(pcm, 2, 10_000, 0)
  expect(detector.beatsUs).toEqual([700_000])
})
