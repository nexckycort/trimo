import { createStore } from '@tanstack/react-store'
import {
  decodeFavorites,
  encodeFavorites,
  toggleInFavorites,
} from '@trimo/core'
import { readPreference, writePreference } from '@/settings/preferences-storage'

const STORAGE_KEY = 'trimo.favoriteSounds'

export const favoriteSounds = createStore({
  favorites: decodeFavorites(readPreference(STORAGE_KEY) ?? ''),
})

export const toggleFavoriteSound = (id: string) => {
  const favorites = toggleInFavorites(favoriteSounds.state.favorites, id)
  favoriteSounds.setState(() => ({ favorites }))
  writePreference(STORAGE_KEY, encodeFavorites(favorites))
}
