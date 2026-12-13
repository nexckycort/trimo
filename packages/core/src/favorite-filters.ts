import { Option, Schema } from 'effect'
import { FilterKind } from './project.ts'

const Saved = Schema.Struct({ favorites: Schema.Array(Schema.String) })

const decode = Schema.decodeUnknownOption(Schema.fromJsonString(Saved))

const isKind = Schema.is(FilterKind)

export const decodeFavoriteFilters = (json: string): FilterKind[] =>
  Option.match(decode(json), {
    onNone: () => [],
    onSome: (saved) => [...new Set(saved.favorites.filter(isKind))],
  })

export const encodeFavoriteFilters = (favorites: readonly FilterKind[]) =>
  JSON.stringify({ favorites })
