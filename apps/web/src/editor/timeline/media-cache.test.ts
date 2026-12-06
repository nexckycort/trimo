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

test('a failed thumbnail frees its slot and is not asked for again', () => {
  const cache = createMediaCache()
  const askAll = () => {
    Array.from({ length: 4 }, (_, asset) =>
      Array.from({ length: 12 }, (__, second) =>
        cache.thumbnail(`broken${asset}`, second * 1_000_000, 1_000_000)
      )
    )
    cache.takeThumbnailRequests()
  }
  askAll()
  askAll()
  expect(cache.state.pending).toBe(48)
  Array.from({ length: 4 }, (_, asset) =>
    Array.from({ length: 12 }, (__, second) =>
      cache.addThumbnail(`broken${asset}`, second * 1_000_000, null)
    )
  )
  expect(cache.state.pending).toBe(0)
  expect(cache.thumbnail('broken0', 0, 1_000_000)).toBeNull()
  expect(cache.thumbnail('fine', 0, 1_000_000)).toBeNull()
  expect(cache.takeThumbnailRequests()).toEqual([
    { assetId: 'fine', sourceUs: 0 },
  ])
})

test('one asset that never answers cannot take every request slot', () => {
  const cache = createMediaCache()
  Array.from({ length: 20 }, (_, second) =>
    cache.thumbnail('stuck', second * 1_000_000, 1_000_000)
  )
  cache.thumbnail('other', 0, 1_000_000)
  expect(
    cache
      .takeThumbnailRequests()
      ?.filter((wanted) => wanted.assetId === 'stuck')
  ).toHaveLength(12)
  expect(cache.thumbnail('other', 0, 1_000_000)).toBeNull()
  expect(cache.state.pending).toBe(13)
})

test('an unavailable thumbnail is retried when its asset becomes readable', () => {
  const cache = createMediaCache()
  cache.thumbnail('new', 0, 1_000_000)
  cache.takeThumbnailRequests()
  cache.addThumbnail('new', 0, null)
  cache.thumbnail('new', 0, 1_000_000)
  expect(cache.takeThumbnailRequests()).toBeNull()
  cache.retry('new')
  cache.thumbnail('new', 0, 1_000_000)
  expect(cache.takeThumbnailRequests()).toEqual([
    { assetId: 'new', sourceUs: 0 },
  ])
})
