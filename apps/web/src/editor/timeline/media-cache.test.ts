import { expect, test } from 'bun:test'
import { createMediaCache, thumbnailStepUs } from './media-cache'

const bitmap = () =>
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Bun has no ImageBitmap, so the cache gets a stand-in
  ({ width: 160, height: 90, close: () => {} }) as unknown as ImageBitmap

test('thumbnails are spaced wider as the timeline zooms out', () => {
  expect(thumbnailStepUs(30_000)).toBe(100_000)
  expect(thumbnailStepUs(1_400_000)).toBe(2_000_000)
  expect(thumbnailStepUs(1e12)).toBe(300_000_000)
})

test('a missing thumbnail is requested once and a close one stands in', () => {
  const cache = createMediaCache()
  const near = bitmap()
  expect(cache.thumbnail('a', 1_200_000, 1_000_000)).toBeNull()
  expect(cache.thumbnail('a', 1_700_000, 1_000_000)).toBeNull()
  expect(cache.takeThumbnailRequests()).toEqual([
    { assetId: 'a', sourceUs: 1_000_000 },
  ])
  cache.addThumbnail('a', 1_000_000, near)
  expect(cache.thumbnail('a', 2_100_000, 1_000_000)).toBe(near)
  expect(cache.takeThumbnailRequests()).toEqual([
    { assetId: 'a', sourceUs: 2_000_000 },
  ])
  expect(cache.takeThumbnailRequests()).toBeNull()
})
