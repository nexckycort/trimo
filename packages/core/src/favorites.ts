import { Option, Schema } from 'effect'

const decode = Schema.decodeUnknownOption(
  Schema.fromJsonString(
    Schema.Struct({ favorites: Schema.Array(Schema.String) })
  )
)

export const decodeFavorites = (json: string): readonly string[] =>
  Option.match(decode(json), {
    onNone: () => [],
    onSome: (saved) => [...new Set(saved.favorites)],
  })

export const encodeFavorites = (favorites: readonly string[]) =>
  JSON.stringify({ favorites })

export const toggleInFavorites = (
  favorites: readonly string[],
  id: string
): readonly string[] =>
  favorites.includes(id)
    ? favorites.filter((favorite) => favorite !== id)
    : [...favorites, id]
