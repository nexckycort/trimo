import { createStore } from '@tanstack/react-store'
import {
  decodeFavoriteFilters,
  encodeFavoriteFilters,
  type FilterKind,
  toggleFavoriteFilter,
} from '@trimo/core'
import { readPreference, writePreference } from '@/settings/preferences-storage'

const STORAGE_KEY = 'trimo.favoriteFilters'

export const favoriteFilters = createStore({
  favorites: decodeFavoriteFilters(readPreference(STORAGE_KEY) ?? ''),
})

export const toggleFavorite = (kind: FilterKind) => {
  const favorites = toggleFavoriteFilter(favoriteFilters.state.favorites, kind)
  favoriteFilters.setState(() => ({ favorites }))
  writePreference(STORAGE_KEY, encodeFavoriteFilters(favorites))
}
