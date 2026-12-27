import { expect, test } from 'bun:test'
import {
  addBrandMedia,
  defaultBrandLibrary,
  readBrandLibrary,
  encodeBrandLibrary,
  updateActiveKit,
} from '@trimo/core'
import { createBrandWriter } from './brand-persistence'

const empty = defaultBrandLibrary('kit', 'Brand')

test('distinguishes damaged and newer brand libraries', () => {
  expect(readBrandLibrary(encodeBrandLibrary(empty))).toEqual({
    _tag: 'Ok',
    library: empty,
  })
  expect(readBrandLibrary('{')).toEqual({ _tag: 'Corrupt' })
  expect(
    readBrandLibrary(JSON.stringify({ version: empty.version + 1 }))
  ).toEqual({ _tag: 'FromNewerVersion' })
})

test('failed writes keep the library and its files until a retry succeeds', async () => {
  const original = updateActiveKit(empty, (kit) =>
    addBrandMedia(kit, [
      {
        id: 'logo',
        file: 'logo.png',
        category: 'logos',
        width: 10,
        height: 10,
      },
    ])
  )
  let current = original
  const events: string[] = []
  const first = Promise.withResolvers<void>()
  const save = createBrandWriter(
    () => current,
    async () => {
      events.push('write')
      if (events.length === 1) await first.promise
    },
    (next) => {
      current = next
      events.push('publish')
    },
    (name) => events.push(name),
    () => events.push('failed')
  )
  const failed = save(() => empty)
  first.reject(new Error('write failed'))
  expect(await failed).toBe(false)
  expect(current).toBe(original)
  expect(events).toEqual(['write', 'failed'])
  expect(await save(() => empty)).toBe(true)
  expect(events).toEqual(['write', 'failed', 'write', 'publish', 'logo.png'])
})

test('queued edits use the last committed library', async () => {
  let current = empty
  const writes: string[][] = []
  const save = createBrandWriter(
    () => current,
    async (library) => {
      writes.push([...library.recent])
    },
    (library) => {
      current = library
    },
    () => {},
    (error) => {
      throw error
    }
  )
  const add = (color: string) =>
    save((library) => ({ ...library, recent: [...library.recent, color] }))
  await Promise.all([add('#112233'), add('#445566')])
  expect(writes).toEqual([['#112233'], ['#112233', '#445566']])
})
