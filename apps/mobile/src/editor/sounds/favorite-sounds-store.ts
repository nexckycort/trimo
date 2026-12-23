import {
  decodeFavorites,
  encodeFavorites,
  toggleInFavorites,
} from '@trimo/core'
import { File, Paths } from 'expo-file-system'
import { create } from 'zustand'

const favoritesFile = () => new File(Paths.document, 'favorite-sounds.json')

const savedFavorites = () => {
  const file = favoritesFile()
  return file.exists ? decodeFavorites(file.textSync()) : []
}

export const useFavoriteSounds = create<{ favorites: readonly string[] }>()(
  () => ({ favorites: savedFavorites() })
)

export const toggleFavoriteSound = (id: string) => {
  const favorites = toggleInFavorites(
    useFavoriteSounds.getState().favorites,
    id
  )
  useFavoriteSounds.setState({ favorites })
  void favoritesFile().write(encodeFavorites(favorites))
}
