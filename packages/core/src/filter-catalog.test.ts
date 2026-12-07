import { describe, expect, test } from 'bun:test'
import {
  FILTER_CATEGORIES,
  FILTER_GRADES,
  type FilterGrade,
  matchesFilterQuery,
  toggleFavoriteFilter,
} from './filter-catalog.ts'
import { FILTER_KINDS, setClipFilter } from './filters.ts'
import { projectWith, videoAsset } from './fixtures.test-support.ts'
import { decodeProject, encodeProject } from './project-file.ts'

const grade = (
  kind: FilterGrade,
  [red, green, blue]: readonly [number, number, number]
): [number, number, number] => {
  const channel = (row: number) => {
    const [r = 0, g = 0, b = 0, offset = 0] = FILTER_GRADES[kind].slice(
      row * 4,
      row * 4 + 4
    )
    return Math.min(1, Math.max(0, r * red + g * green + b * blue + offset))
  }
  return [channel(0), channel(1), channel(2)]
}

const gray = (value: number) => [value, value, value] as const

const spread = (rgb: readonly number[]) => Math.max(...rgb) - Math.min(...rgb)

describe('FILTER_GRADES', () => {
  test('holds a 3×4 matrix of finite numbers per grade', () => {
    Object.values(FILTER_GRADES).forEach((rows) => {
      expect(rows).toHaveLength(12)
      rows.forEach((value) => expect(Number.isFinite(value)).toBe(true))
    })
  })

  test('grades every filter kind the original six lack', () => {
    expect(Object.keys(FILTER_GRADES).toSorted()).toEqual(
      FILTER_KINDS.slice(6).toSorted()
    )
  })

  test('teal and orange pushes shadows to blue and highlights to orange', () => {
    const [shadowRed, , shadowBlue] = grade('tealOrange', gray(0.15))
    const [highRed, , highBlue] = grade('tealOrange', gray(0.85))
    expect(shadowBlue).toBeGreaterThan(shadowRed)
    expect(highRed).toBeGreaterThan(highBlue)
  })

  test('orange and green tints the shadows green', () => {
    const [red, green, blue] = grade('orangeGreen', gray(0.2))
    expect(green).toBeGreaterThan(red)
    expect(green).toBeGreaterThan(blue)
  })

  test('good night darkens the picture and keeps its shadows blue', () => {
    const shadow = grade('goodNight', gray(0.2))
    const mid = grade('goodNight', gray(0.5))
    expect(shadow[2]).toBeGreaterThan(shadow[0])
    expect(mid.reduce((sum, value) => sum + value) / 3).toBeLessThan(0.5)
  })

  test('golden night warms the highlights and deepens the shadows', () => {
    const [red, , blue] = grade('goldenNight', gray(0.85))
    expect(red).toBeGreaterThan(blue)
    expect(grade('goldenNight', gray(0.2))[1]).toBeLessThan(0.2)
  })

  test('high saturation and Las Vegas spread the channels apart', () => {
    const skin = [0.85, 0.6, 0.45] as const
    expect(spread(grade('highSaturation', skin))).toBeGreaterThan(spread(skin))
    expect(spread(grade('lasVegas', skin))).toBeGreaterThan(spread(skin))
  })
})

describe('FILTER_CATEGORIES', () => {
  test('puts every filter kind in at least one category', () => {
    const listed = new Set(
      FILTER_CATEGORIES.flatMap((category) => category.kinds)
    )
    expect([...listed].toSorted()).toEqual(FILTER_KINDS.toSorted())
  })

  test('features the new grades', () => {
    expect<string[]>(FILTER_CATEGORIES[0].kinds.toSorted()).toEqual(
      Object.keys(FILTER_GRADES).toSorted()
    )
  })
})

describe('toggleFavoriteFilter', () => {
  test('adds a filter that is not a favorite at the end', () => {
    expect(toggleFavoriteFilter(['mono'], 'tealOrange')).toEqual([
      'mono',
      'tealOrange',
    ])
  })

  test('removes a favorite filter', () => {
    expect(toggleFavoriteFilter(['mono', 'tealOrange'], 'mono')).toEqual([
      'tealOrange',
    ])
  })

  test('toggling twice restores the favorites', () => {
    const favorites = ['sepia', 'goodNight'] as const
    expect(
      toggleFavoriteFilter(toggleFavoriteFilter(favorites, 'vivid'), 'vivid')
    ).toEqual([...favorites])
  })
})

describe('matchesFilterQuery', () => {
  test('ignores case, accents and surrounding spaces', () => {
    expect(matchesFilterQuery('Saturación alta', ' SATURACION ')).toBe(true)
    expect(matchesFilterQuery('Azul anaranjado', 'naranja')).toBe(true)
  })

  test('rejects a name without the query', () => {
    expect(matchesFilterQuery('Buenas noches', 'vegas')).toBe(false)
  })

  test('an empty query matches every name', () => {
    expect(matchesFilterQuery('Sepia', '')).toBe(true)
  })
})

test('a project with a new grade survives a save', () => {
  const project = setClipFilter(
    projectWith(videoAsset('a', 1_000_000)),
    'clip-a',
    'lasVegas'
  )
  const decoded = decodeProject(encodeProject(project))
  expect(decoded._tag === 'Ok' && decoded.project.clips[0]?.filter).toBe(
    'lasVegas'
  )
})
