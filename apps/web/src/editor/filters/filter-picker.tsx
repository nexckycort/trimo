import { useSelector } from '@tanstack/react-store'
import {
  emptyFilterTab,
  FILTER_CATEGORIES,
  type FilterChoice,
  type FilterKind,
  filterTabKinds,
  initialFilterTab,
} from '@trimo/core'
import { type ReactNode, useState } from 'react'
import BlockIcon from '~icons/material-symbols/block'
import BookmarkIcon from '~icons/material-symbols/bookmark'
import BookmarkOutlineIcon from '~icons/material-symbols/bookmark-outline'
import SearchIcon from '~icons/material-symbols/search'
import { Input } from '@/components/ui/input'
import { OptionGrid, OptionTile } from '@/components/ui/option-grid'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { strings } from '@/i18n/strings'
import { cn } from '@/lib/utils'
import { favoriteFilters, toggleFavorite } from './favorite-filters-store'
import { FilterSwatch } from './filter-swatch'

export type ExtraItem = { value: string; label: string; icon: ReactNode }

export type ExtraTab = { label: string; items: readonly ExtraItem[] }

const NONE = 'none'

export function FilterPicker({
  selected,
  extra,
  onChoose,
}: {
  selected: FilterChoice
  extra: ExtraTab
  onChoose: (value: string) => void
}) {
  const favorites = useSelector(favoriteFilters, (state) => state.favorites)
  const [tab, setTab] = useState(() => initialFilterTab(selected))
  const [query, setQuery] = useState('')
  const kinds = filterTabKinds(tab, favorites, { query, nameOf })
  const empty = emptyFilterTab(tab, kinds, query)
  const saved = new Set(favorites)
  const searching = tab === 'search' && query !== ''
  return (
    <div className='flex flex-col gap-2'>
      <ToggleGroup
        type='single'
        aria-label={strings.webVisual.filterBrowser}
        value={tab}
        onValueChange={(value) => {
          const next = tabs(extra).find((candidate) => candidate.id === value)
          if (next) setTab(next.id)
        }}
        className='w-full overflow-x-auto'
      >
        {tabs(extra).map((item) => (
          <ToggleGroupItem
            key={item.id}
            value={item.id}
            aria-label={item.label}
            className='flex-none'
          >
            {item.icon ?? item.label}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      {tab === 'search' ? (
        <Input
          type='search'
          aria-label={strings.filters.search}
          placeholder={strings.filters.search}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          autoComplete='off'
          autoFocus
        />
      ) : null}
      {empty ? (
        <p className='py-6 text-center text-sm text-muted-foreground'>
          {EMPTY_HINTS[empty]}
        </p>
      ) : (
        <OptionGrid
          aria-label={strings.filters.title}
          value={valueOf(selected)}
          onValueChange={onChoose}
        >
          {searching ? null : (
            <OptionTile value={NONE} label={strings.filters.none}>
              <BlockIcon className='text-muted-foreground' />
            </OptionTile>
          )}
          {tab === 'extra'
            ? extra.items.map((item) => (
                <OptionTile
                  key={item.value}
                  value={item.value}
                  label={item.label}
                >
                  {item.icon}
                </OptionTile>
              ))
            : kinds.map((kind) => (
                <KindTile key={kind} kind={kind} favorite={saved.has(kind)} />
              ))}
        </OptionGrid>
      )}
    </div>
  )
}

function KindTile({ kind, favorite }: { kind: FilterKind; favorite: boolean }) {
  return (
    <div className='group/card relative flex min-w-0 flex-col'>
      <OptionTile value={kind} label={nameOf(kind)}>
        <FilterSwatch kind={kind} />
      </OptionTile>
      <button
        type='button'
        aria-label={
          favorite
            ? strings.filters.removeFavorite
            : strings.filters.addFavorite
        }
        aria-pressed={favorite}
        title={
          favorite
            ? strings.filters.removeFavorite
            : strings.filters.addFavorite
        }
        onClick={() => toggleFavorite(kind)}
        className={cn(
          'absolute top-1.5 left-1.5 flex size-5 items-center justify-center rounded-full bg-scrim text-primary-foreground outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 [&_svg]:size-3.5'
        )}
      >
        {favorite ? <BookmarkIcon /> : <BookmarkOutlineIcon />}
      </button>
    </div>
  )
}

const nameOf = (kind: FilterKind) => strings.filters.kinds[kind]

const valueOf = (selected: FilterChoice) =>
  'extra' in selected ? selected.extra : (selected.kind ?? NONE)

const tabs = (extra: ExtraTab) => [
  {
    id: 'search' as const,
    label: strings.filters.search,
    icon: <SearchIcon />,
  },
  {
    id: 'favorites' as const,
    label: strings.filters.favorites,
    icon: <BookmarkOutlineIcon />,
  },
  ...FILTER_CATEGORIES.map((category) => ({
    id: category.id,
    label: strings.filters.categories[category.id],
    icon: null,
  })),
  { id: 'extra' as const, label: extra.label, icon: null },
]

const EMPTY_HINTS = {
  noFavorites: strings.filters.favoritesEmpty,
  noResults: strings.filters.noResults,
}
