import { describe, expect, test } from 'bun:test'
import {
  batchBytes,
  batchFraction,
  batchPosition,
  type BatchItem,
} from './compress-batch'

const items: BatchItem<string>[] = [
  { tag: 'done', result: 'a', beforeBytes: 10, afterBytes: 4 },
  { tag: 'cancelled' },
  { tag: 'running', fraction: 0.5 },
  { tag: 'waiting' },
]

describe('compress batch', () => {
  test('a settled video counts as whole, the running one by its progress', () => {
    expect(batchFraction(items)).toBe(2.5 / 4)
    expect(batchFraction([])).toBe(0)
  })

  test('the position is the video being compressed now', () => {
    expect(batchPosition(items)).toBe(3)
    expect(batchPosition(items.slice(0, 2))).toBe(2)
  })

  test('cancelling a later item does not advance the active video', () => {
    expect(
      batchPosition([
        { tag: 'running', fraction: 0.1 },
        { tag: 'waiting' },
        { tag: 'cancelled' },
      ])
    ).toBe(1)
    expect(
      batchPosition([
        { tag: 'cancelled' },
        { tag: 'waiting' },
        { tag: 'cancelled' },
      ])
    ).toBe(2)
    expect(batchPosition([])).toBe(0)
  })
  test('the sizes add up only the compressed videos', () => {
    expect(batchBytes(items)).toEqual({ before: 10, after: 4 })
  })
})
