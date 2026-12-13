import { expect, test } from 'bun:test'
import { createBoundedCache, pixelStats, sampleTimes } from './math'
test('samples the half-open interval without crossing its end', () => {
  expect(sampleTimes({ startUs: 100, endUs: 201 }, 3)).toEqual([100, 150, 200])
  expect(sampleTimes({ startUs: 100, endUs: 101 }, 24)).toEqual([100])
  expect(() => sampleTimes({ startUs: 5, endUs: 5 }, 8)).toThrow()
})
test('black detection and color palette use real pixels', () => {
  const data = new Uint8ClampedArray([0, 0, 0, 255, 255, 255, 255, 255])
  expect(pixelStats(data).darkFraction).toBe(0.5)
  expect(pixelStats(data).meanLuminance).toBeCloseTo(0.5)
  expect(pixelStats(data).palette).toEqual([
    { color: expect.stringMatching(/^#0{6}$/), fraction: 0.5 },
    { color: expect.stringMatching(/^#f{6}$/), fraction: 0.5 },
  ])
})
test('LRU accounts for replacements and preserves recent entries', () => {
  const cache = createBoundedCache<string>(10)
  cache.set('a', 'a', 4)
  cache.set('b', 'b', 4)
  expect(cache.get('a')).toBe('a')
  cache.set('c', 'c', 4)
  expect(cache.get('b')).toBeUndefined()
  expect(cache.bytes).toBe(8)
  cache.set('a', 'A', 2)
  expect(cache.bytes).toBe(6)
  cache.clear()
  expect(cache.bytes).toBe(0)
})
