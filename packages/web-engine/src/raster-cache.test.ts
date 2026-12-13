import { expect, test } from 'bun:test'
import { RasterCache } from './raster-cache.ts'

test('never evicts a texture used this frame even if the soft budget is exceeded', () => {
  const released: string[] = []
  const cache = new RasterCache<string, string>(10, (value) =>
    released.push(value)
  )
  cache.beginTick()
  cache.put('a', 'a', 6)
  cache.put('b', 'b', 6)
  cache.endTick()
  expect(cache.bytes).toBe(12)
  cache.beginTick()
  expect(cache.get('b')).toBe('b')
  cache.endTick()
  expect(released).toEqual(['a'])
  expect(cache.bytes).toBe(6)
  cache.clear()
  expect(released).toEqual(['a', 'b'])
  expect(cache.bytes).toBe(0)
})

test('evicts in LRU order, releases replaced and removed textures once', () => {
  const released: string[] = []
  const cache = new RasterCache<string, string>(12, (value) =>
    released.push(value)
  )
  cache.put('a', 'a', 4)
  cache.put('b', 'b', 4)
  cache.get('a')
  cache.beginTick()
  cache.put('c', 'c', 8)
  cache.endTick()
  expect(released).toEqual(['b'])
  cache.put('a', 'a2', 4)
  cache.retain(new Set(['c']))
  expect(released).toEqual(['b', 'a', 'a2'])
})
