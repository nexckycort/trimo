import { describe, expect, test } from 'bun:test'
import { type ProjectRow, visibleProjects } from './project-list'

const row = (
  id: string,
  name: string,
  updatedAt: number,
  durationUs: number
): ProjectRow => ({
  id,
  name,
  clipCount: 1,
  durationUs,
  updatedAt,
  coverUri: undefined,
  coverTimeUs: 0,
})

const rows = [
  row('a', 'Día de diseño', 2, 25_000_000),
  row('b', 'GRWM', 3, 7_000_000),
  row('c', 'mini vlog', 1, 12_000_000),
  row('d', 'Mi vlog', 4, 17_000_000),
]

const collator = new Intl.Collator('es', { sensitivity: 'base', numeric: true })

const ids = (list: ProjectRow[]) => list.map((project) => project.id)

describe('visibleProjects', () => {
  test('sorts by most recent first', () => {
    expect(ids(visibleProjects(rows, '', 'recent', collator))).toEqual([
      'd',
      'b',
      'a',
      'c',
    ])
  })

  test('sorts by name ignoring case', () => {
    expect(ids(visibleProjects(rows, '', 'name', collator))).toEqual([
      'a',
      'b',
      'd',
      'c',
    ])
  })

  test('sorts by longest duration first', () => {
    expect(ids(visibleProjects(rows, '', 'duration', collator))).toEqual([
      'a',
      'd',
      'c',
      'b',
    ])
  })

  test('filters by name ignoring case and accents', () => {
    expect(ids(visibleProjects(rows, '  VLOG ', 'recent', collator))).toEqual([
      'd',
      'c',
    ])
    expect(ids(visibleProjects(rows, 'dia', 'recent', collator))).toEqual(['a'])
  })

  test('keeps the input untouched', () => {
    const before = ids(rows)
    visibleProjects(rows, '', 'name', collator)
    expect(ids(rows)).toEqual(before)
  })
})
