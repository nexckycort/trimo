import { expect, test } from 'bun:test'
import { createLibraryRows } from './library-rows'

test('refresh reads only new or saved rows, ignoring sidecars and deleted files', async () => {
  const reads: string[] = []
  const rows = createLibraryRows(async (file: { name: string }) => {
    reads.push(file.name)
    return file.name === 'bad.json' ? null : { name: file.name }
  })
  const a = { name: 'a.json' }
  const b = { name: 'b.json' }
  const files = [a, b, { name: 'a.history' }, { name: 'bad.json' }]
  const first = await rows.list(files)
  expect(first).toEqual([a, b])
  rows.invalidate('a')
  const next = await rows.list([b, a])
  expect(next[0]).toBe(first[1])
  expect(next[1]).not.toBe(first[0])
  rows.invalidate('b')
  expect(await rows.list([a])).toEqual([a])
  expect(reads).toEqual(['a.json', 'b.json', 'bad.json', 'a.json'])
})

test('overlapping refreshes share a read and retry failed reads', async () => {
  let reads = 0
  const rows = createLibraryRows(async () => {
    if (++reads === 1) throw new Error('read failed')
    return { reads }
  })
  const files = [{ name: 'a.json' }]
  await Promise.allSettled([rows.list(files), rows.list(files)])
  expect(await rows.list(files)).toEqual([{ reads: 2 }])
})

test('a late unreadable row cannot evict its replacement', async () => {
  const first = Promise.withResolvers<{ name: string } | null>()
  let reads = 0
  const rows = createLibraryRows(async () =>
    ++reads === 1 ? first.promise : { name: 'renamed' }
  )
  const files = [{ name: 'a.json' }]
  const initial = rows.list(files)
  rows.invalidate('a')
  expect(await rows.list(files)).toEqual([{ name: 'renamed' }])
  first.resolve(null)
  await initial
  expect(await rows.list(files)).toEqual([{ name: 'renamed' }])
  expect(reads).toBe(2)
})

test('a file that failed decoding is read again', async () => {
  let valid = false
  const rows = createLibraryRows(async () => (valid ? { id: 'a' } : null))
  const files = [{ name: 'a.json' }]
  expect(await rows.list(files)).toEqual([])
  valid = true
  expect(await rows.list(files)).toEqual([{ id: 'a' }])
})

test('an unreadable file does not hide its siblings and is retried', async () => {
  const files = [{ name: 'a.json' }, { name: 'b.json' }]
  let failing = true
  const rows = createLibraryRows(
    async (file: { name: string }) => {
      if (failing && file.name === 'a.json') throw new Error('unreadable')
      return file
    },
    (_, file) => ({ name: 'failed ' + file.name })
  )
  expect(await rows.list(files)).toEqual([
    { name: 'failed a.json' },
    { name: 'b.json' },
  ])
  failing = false
  expect(await rows.list(files)).toEqual(files)
})
