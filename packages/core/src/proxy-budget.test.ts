import { describe, expect, test } from 'bun:test'
import { proxiesToEvict } from './proxy-budget.ts'

const proxy = (name: string, bytes: number, usedAt: number) => ({
  name,
  bytes,
  usedAt,
})

describe('proxiesToEvict', () => {
  test('keeps everything within the budget', () => {
    expect(proxiesToEvict([proxy('a', 50, 1), proxy('b', 50, 2)], 100)).toEqual(
      []
    )
    expect(proxiesToEvict([], 100)).toEqual([])
  })

  test('evicts the least recently used until it fits', () => {
    expect(
      proxiesToEvict(
        [
          proxy('new', 60, 4),
          proxy('oldest', 30, 1),
          proxy('old', 30, 2),
          proxy('recent', 30, 3),
        ],
        100
      )
    ).toEqual(['oldest', 'old'])
  })

  test('never evicts the last used project, even over the budget', () => {
    expect(
      proxiesToEvict(
        [proxy('a', 90, 2), proxy('b', 90, 2), proxy('c', 1, 1)],
        100
      )
    ).toEqual(['c'])
  })
})
