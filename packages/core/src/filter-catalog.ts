import type { FilterKind } from './project.ts'

export type FilterGrade = Exclude<
  FilterKind,
  'mono' | 'sepia' | 'vivid' | 'warm' | 'cool' | 'fade'
>

export const FILTER_GRADES: Readonly<Record<FilterGrade, readonly number[]>> = {
  goldenNight: [
    1.5278, -0.1466, -0.0148, -0.1432, -0.0389, 1.2721, -0.0132, -0.14, -0.0296,
    -0.0995, 1.0562, -0.1036,
  ],
  highSaturation: [
    1.7316, -0.5046, -0.0509, -0.063, -0.1429, 1.3114, -0.0485, -0.06, -0.1357,
    -0.4566, 1.6563, -0.057,
  ],
  tealOrange: [
    1.4513, -0.1392, -0.0141, -0.129, -0.0351, 1.147, -0.0119, -0.05, -0.0281,
    -0.0944, 1.0025, 0.05,
  ],
  lasVegas: [
    1.5332, -0.3336, -0.0337, 0.007, -0.0937, 1.228, -0.0318, -0.0012, -0.0865,
    -0.2911, 1.3953, -0.0288,
  ],
  orangeGreen: [
    1.3271, -0.0457, -0.0046, -0.1284, -0.0119, 1.1359, -0.004, -0.02, -0.0093,
    -0.0312, 0.9141, -0.0168,
  ],
  goodNight: [
    1.426, -0.1762, -0.0178, -0.206, -0.0429, 1.0654, -0.0146, -0.114, -0.0357,
    -0.1202, 0.9959, 0.035,
  ],
}

export const FILTER_CATEGORIES = [
  {
    id: 'featured',
    kinds: [
      'goldenNight',
      'highSaturation',
      'tealOrange',
      'lasVegas',
      'orangeGreen',
      'goodNight',
    ],
  },
  {
    id: 'cinema',
    kinds: ['tealOrange', 'orangeGreen', 'goodNight', 'goldenNight', 'fade'],
  },
  { id: 'classic', kinds: ['mono', 'sepia', 'fade'] },
  {
    id: 'color',
    kinds: ['vivid', 'warm', 'cool', 'highSaturation', 'lasVegas'],
  },
] as const satisfies readonly {
  id: string
  kinds: readonly FilterKind[]
}[]

export type FilterCategory = (typeof FILTER_CATEGORIES)[number]['id']

export const toggleFavoriteFilter = (
  favorites: readonly FilterKind[],
  kind: FilterKind
): FilterKind[] =>
  favorites.includes(kind)
    ? favorites.filter((favorite) => favorite !== kind)
    : [...favorites, kind]

const folded = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim()

export const matchesFilterQuery = (name: string, query: string) =>
  folded(name).includes(folded(query))
