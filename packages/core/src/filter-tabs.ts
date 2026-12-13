import {
  FILTER_CATEGORIES,
  type FilterCategory,
  matchesFilterQuery,
} from './filter-catalog.ts'
import { FILTER_KINDS } from './filters.ts'
import type { FilterKind } from './project.ts'

export type FilterTab = 'search' | 'favorites' | FilterCategory | 'extra'

export type FilterChoice = { kind: FilterKind | null } | { extra: string }

export const initialFilterTab = (choice: FilterChoice): FilterTab => {
  if ('extra' in choice) return 'extra'
  return (
    FILTER_CATEGORIES.find((category) =>
      category.kinds.some((kind) => kind === choice.kind)
    )?.id ?? 'featured'
  )
}

export const filterTabKinds = (
  tab: FilterTab,
  favorites: readonly FilterKind[],
  search: { query: string; nameOf: (kind: FilterKind) => string }
): readonly FilterKind[] => {
  if (tab === 'extra') return []
  if (tab === 'favorites') return favorites
  if (tab === 'search')
    return FILTER_KINDS.filter((kind) =>
      matchesFilterQuery(search.nameOf(kind), search.query)
    )
  return FILTER_CATEGORIES.find((category) => category.id === tab)?.kinds ?? []
}

export const emptyFilterTab = (
  tab: FilterTab,
  kinds: readonly FilterKind[],
  query: string
) => {
  if (kinds.length > 0) return null
  if (tab === 'favorites') return 'noFavorites'
  if (tab === 'search' && query) return 'noResults'
  return null
}
