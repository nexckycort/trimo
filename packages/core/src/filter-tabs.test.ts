import { expect, test } from 'bun:test'
import {
  emptyFilterTab,
  filterTabKinds,
  initialFilterTab,
} from './filter-tabs.ts'
import { FILTER_KINDS } from './filters.ts'
import type { FilterKind } from './project.ts'

const NAMES: Partial<Record<FilterKind, string>> = {
  tealOrange: 'Azul anaranjado',
  orangeGreen: 'Naranja verde',
  goodNight: 'Buenas noches',
}

const search = (query: string) => ({
  query,
  nameOf: (kind: FilterKind) => NAMES[kind] ?? kind,
})

test('opens on the featured tab when no filter is chosen', () => {
  expect(initialFilterTab({ kind: null })).toBe('featured')
})

test('opens on the first category holding the chosen filter', () => {
  expect(initialFilterTab({ kind: 'mono' })).toBe('classic')
  expect(initialFilterTab({ kind: 'vivid' })).toBe('color')
  expect(initialFilterTab({ kind: 'tealOrange' })).toBe('featured')
})

test('opens on the extra tab when a LUT is chosen', () => {
  expect(initialFilterTab({ extra: 'lut-1' })).toBe('extra')
})

test('the favorites tab lists favorites in the order they were saved', () => {
  expect(
    filterTabKinds('favorites', ['goodNight', 'mono'], search(''))
  ).toEqual(['goodNight', 'mono'])
})

test('search finds filters by their shown name', () => {
  expect(filterTabKinds('search', [], search('naranja'))).toEqual([
    'tealOrange',
    'orangeGreen',
  ])
})

test('an empty search lists every filter', () => {
  expect(filterTabKinds('search', [], search(''))).toEqual(FILTER_KINDS)
})

test('a category tab lists its members', () => {
  expect(filterTabKinds('classic', [], search(''))).toEqual([
    'mono',
    'sepia',
    'fade',
  ])
})

test('empty favorites and empty searches say why', () => {
  expect(emptyFilterTab('favorites', [], '')).toBe('noFavorites')
  expect(emptyFilterTab('search', [], 'zzz')).toBe('noResults')
  expect(emptyFilterTab('search', ['mono'], 'mo')).toBeNull()
  expect(emptyFilterTab('featured', [], '')).toBeNull()
})
