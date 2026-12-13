import { expect, test } from 'bun:test'
import {
  decodeFavoriteFilters,
  encodeFavoriteFilters,
} from './favorite-filters.ts'
import { toggleFavoriteFilter } from './filter-catalog.ts'
import { FILTER_KINDS } from './filters.ts'

test('every filter survives a save in the order it was saved', () => {
  const favorites = FILTER_KINDS.toReversed()
  expect(decodeFavoriteFilters(encodeFavoriteFilters(favorites))).toEqual(
    favorites
  )
})

test('a damaged file has no favorites', () => {
  expect(decodeFavoriteFilters('{"favorites":[')).toEqual([])
})

test('a filter this version does not know is dropped', () => {
  expect(
    decodeFavoriteFilters('{"favorites":["neon","tealOrange","mono"]}')
  ).toEqual(['tealOrange', 'mono'])
})

test('a filter saved twice is kept once', () => {
  expect(decodeFavoriteFilters('{"favorites":["mono","mono"]}')).toEqual([
    'mono',
  ])
})

test('toggling a favorite and saving keeps it, toggling again removes it', () => {
  const saved = encodeFavoriteFilters(toggleFavoriteFilter([], 'goodNight'))
  expect(decodeFavoriteFilters(saved)).toEqual(['goodNight'])
  expect(
    toggleFavoriteFilter(decodeFavoriteFilters(saved), 'goodNight')
  ).toEqual([])
})
