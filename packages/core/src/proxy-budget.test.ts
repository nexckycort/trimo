import { describe, expect, test } from 'bun:test'
import { lastUsedAt, proxiesToEvict } from './proxy-budget.ts'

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

describe('lastUsedAt', () => {
  test('takes the latest project that uses the asset', () => {
    const projects = [
      { json: '{"a":1}', usedAt: 5 },
      { json: '{"a":1,"b":1}', usedAt: 9 },
      { json: '{"c":1}', usedAt: 12 },
    ]
    expect(lastUsedAt('"a"', projects)).toBe(9)
    expect(lastUsedAt('"missing"', projects)).toBe(0)
  })
})
