import { describe, expect, test } from 'bun:test'
import {
  addFilterSegment,
  deleteFilterSegment,
  FILTER_SEGMENT_DEFAULT_US,
  filterSegmentsOf,
  filterSegmentTrimRangeUs,
  MIN_FILTER_SEGMENT_US,
  moveFilterSegment,
  setFilterSegmentIntensity,
  setFilterSegmentKind,
  splitFilterSegment,
  trimFilterSegment,
} from './filter-segments.ts'
import { projectWith, videoAsset } from './fixtures.test-support.ts'

const withFilter = (atUs = 1_000_000) =>
  addFilterSegment(projectWith(videoAsset('a', 10_000_000)), 'f1', atUs, 'warm')

const only = (project: ReturnType<typeof withFilter>) => {
  const filter = filterSegmentsOf(project).at(0)
  if (!filter) throw new Error('The project has no filter segment')
  return filter
}

describe('addFilterSegment', () => {
  test('adds a full-strength filter at the playhead for the default duration', () => {
    expect(withFilter().filters).toEqual([
      {
        id: 'f1',
        startUs: 1_000_000,
        endUs: 1_000_000 + FILTER_SEGMENT_DEFAULT_US,
        kind: 'warm',
        intensity: 1,
      },
    ])
  })

  test('stays inside the project near its end', () => {
    expect(only(withFilter(9_900_000))).toMatchObject({
      startUs: 10_000_000 - MIN_FILTER_SEGMENT_US,
      endUs: 10_000_000,
    })
  })

  test('keeps older projects without filter segments working', () => {
    const project = projectWith(videoAsset('a', 10_000_000))

    expect(project.filters).toBeUndefined()
    expect(filterSegmentsOf(project)).toEqual([])
  })

  test('does nothing on a project too short for a filter', () => {
    const project = projectWith(videoAsset('a', 100_000))

    expect(addFilterSegment(project, 'f1', 0, 'mono')).toBe(project)
  })
})

describe('moveFilterSegment', () => {
  test('keeps the duration and never starts before zero', () => {
    const project = withFilter()

    expect(only(moveFilterSegment(project, 'f1', 4_000_000))).toMatchObject({
      startUs: 4_000_000,
      endUs: 7_000_000,
    })
    expect(only(moveFilterSegment(project, 'f1', -500))).toMatchObject({
      startUs: 0,
      endUs: 3_000_000,
    })
  })

  test('returns the same project when nothing moves', () => {
    const project = withFilter()

    expect(moveFilterSegment(project, 'f1', 1_000_000)).toBe(project)
    expect(moveFilterSegment(project, 'missing', 0)).toBe(project)
  })
})

describe('trimFilterSegment', () => {
  test('moves one edge and keeps the minimum duration', () => {
    const project = withFilter()

    expect(
      only(trimFilterSegment(project, 'f1', 'start', 500_000))
    ).toMatchObject({ startUs: 1_500_000, endUs: 4_000_000 })
    expect(
      only(trimFilterSegment(project, 'f1', 'end', -10_000_000))
    ).toMatchObject({ startUs: 1_000_000, endUs: 1_500_000 })
    expect(
      only(trimFilterSegment(project, 'f1', 'start', -5_000_000))
    ).toMatchObject({ startUs: 0 })
  })

  test('reports how far each edge can go', () => {
    const filter = only(withFilter())

    expect(filterSegmentTrimRangeUs(filter, 'start')).toEqual({
      minUs: -1_000_000,
      maxUs: 2_500_000,
    })
    expect(filterSegmentTrimRangeUs(filter, 'end')).toEqual({
      minUs: -2_500_000,
      maxUs: Infinity,
    })
  })
})

describe('filter segment look', () => {
  test('changes the kind and clamps the intensity', () => {
    const project = withFilter()

    expect(only(setFilterSegmentKind(project, 'f1', 'mono')).kind).toBe('mono')
    expect(setFilterSegmentKind(project, 'f1', 'warm')).toBe(project)
    expect(only(setFilterSegmentIntensity(project, 'f1', 0.4)).intensity).toBe(
      0.4
    )
    expect(only(setFilterSegmentIntensity(project, 'f1', 3)).intensity).toBe(1)
    expect(setFilterSegmentIntensity(project, 'f1', 1)).toBe(project)
  })
})

describe('deleteFilterSegment', () => {
  test('removes only that segment', () => {
    const project = addFilterSegment(withFilter(), 'f2', 5_000_000, 'cool')

    expect(
      filterSegmentsOf(deleteFilterSegment(project, 'f1')).map(
        (filter) => filter.id
      )
    ).toEqual(['f2'])
    expect(deleteFilterSegment(project, 'missing')).toBe(project)
  })
})

describe('splitFilterSegment', () => {
  test('keeps intensity and stacking order, with independent halves', () => {
    const project = addFilterSegment(
      setFilterSegmentIntensity(withFilter(), 'f1', 0.35),
      'above',
      1_000_000,
      'vivid'
    )
    const split = splitFilterSegment(project, 'f1', 2_500_000.2, 'right')
    const [first, above] = filterSegmentsOf(project)
    if (!first || !above) throw new Error('Expected two filters')
    expect(split.filters).toEqual([
      { ...first, endUs: 2_500_000 },
      { ...first, id: 'right', startUs: 2_500_000 },
      above,
    ])
    expect(
      setFilterSegmentIntensity(split, 'right', 0.8).filters?.map(
        (f) => f.intensity
      )
    ).toEqual([0.35, 0.8, 1])
  })

  test('requires half a second on both sides and a matching segment', () => {
    const project = withFilter()
    for (const cut of [1_499_999, 3_500_001])
      expect(splitFilterSegment(project, 'f1', cut, 'right')).toBe(project)
    for (const cut of [1_500_000, 3_500_000])
      expect(
        splitFilterSegment(project, 'f1', cut, 'right').filters
      ).toHaveLength(2)
    expect(splitFilterSegment(project, 'missing', 2_000_000, 'right')).toBe(
      project
    )
  })
})
