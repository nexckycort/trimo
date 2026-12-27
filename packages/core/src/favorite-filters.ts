import { Schema } from 'effect'
import { decodeFavorites, encodeFavorites } from './favorites.ts'
import { FilterKind } from './project.ts'

const isKind = Schema.is(FilterKind)
export const decodeFavoriteFilters = (json: string) =>
  decodeFavorites(json).filter(isKind)
export const encodeFavoriteFilters = (favorites: readonly FilterKind[]) =>
  encodeFavorites(favorites)
