import { expect, test } from 'bun:test'
import { readAhead } from './read-ahead.ts'

test('returns every text in order, starting only the next few reads', async () => {
  const started: number[] = []
  const readers = readAhead(
    Array.from({ length: 20 }, (_, index) => async () => {
      started.push(index)
      return index
    })
  )
  expect(await readers.at(0)!()).toBe(0)
  expect(started).toHaveLength(4)
  expect(await readers.at(1)!()).toBe(1)
  expect(started).toHaveLength(5)
  expect(await Promise.all(readers.slice(2).map((read) => read()))).toEqual(
    Array.from({ length: 18 }, (_, index) => index + 2)
  )
  expect(started).toHaveLength(20)
})

test('a failed read fails only when its turn comes', async () => {
  const readers = readAhead([
    async () => 'first',
    () => Promise.reject(new Error('unreadable')),
  ])
  expect(await readers.at(0)!()).toBe('first')
  await expect(readers.at(1)!()).rejects.toThrow('unreadable')
})
