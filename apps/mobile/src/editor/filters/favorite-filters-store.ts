import { type FilterKind, toggleFavoriteFilter } from '@trimo/core'
import { File, Paths } from 'expo-file-system'
import { create } from 'zustand'
import {
  decodeFavoriteFilters,
  encodeFavoriteFilters,
} from './favorite-filters'

const favoritesFile = () => new File(Paths.document, 'favorite-filters.json')

const savedFavorites = () => {
  const file = favoritesFile()
  return file.exists ? decodeFavoriteFilters(file.textSync()) : []
}

export const useFavoriteFilters = create<{ favorites: FilterKind[] }>()(() => ({
  favorites: savedFavorites(),
}))

export const toggleFavorite = (kind: FilterKind) => {
  const favorites = toggleFavoriteFilter(
    useFavoriteFilters.getState().favorites,
    kind
  )
  useFavoriteFilters.setState({ favorites })
  void favoritesFile().write(encodeFavoriteFilters(favorites))
}
