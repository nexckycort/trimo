import { PROJECT_SORTS, type ProjectSort } from '@trimo/core'
import CancelIcon from '~icons/material-symbols/cancel'
import SearchIcon from '~icons/material-symbols/search'
import SortIcon from '~icons/material-symbols/sort'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import { strings } from '@/i18n/strings'

const copy = strings.projects

export function ProjectsToolbar({
  query,
  onQueryChange,
  sort,
  onSortChange,
}: {
  query: string
  onQueryChange: (query: string) => void
  sort: ProjectSort
  onSortChange: (sort: ProjectSort) => void
}) {
  return (
    <div className='flex items-center gap-2 px-6 pt-4'>
      <div className='relative max-w-sm flex-1'>
        <SearchIcon
          aria-hidden
          className='pointer-events-none absolute top-1/2 left-2.5 size-5 -translate-y-1/2 text-muted-foreground'
        />
        <Input
          type='search'
          value={query}
          onChange={(event) => onQueryChange(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Escape' && query) {
              event.preventDefault()
              onQueryChange('')
            }
          }}
          placeholder={copy.search}
          aria-label={copy.searchLabel}
          className='px-9 [&::-webkit-search-cancel-button]:hidden'
        />
        {query ? (
          <Button
            variant='ghost'
            size='icon'
            aria-label={copy.clearSearch}
            onClick={() => onQueryChange('')}
            className='absolute top-1/2 right-0.5 size-8 -translate-y-1/2 text-muted-foreground'
          >
            <CancelIcon />
          </Button>
        ) : null}
      </div>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant='outline'
            aria-label={`${copy.sort}, ${copy.sortBy[sort]}`}
          >
            <SortIcon />
            {copy.sortBy[sort]}
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align='start'>
          <DropdownMenuLabel>{copy.sort}</DropdownMenuLabel>
          <DropdownMenuRadioGroup value={sort}>
            {PROJECT_SORTS.map((option) => (
              <DropdownMenuRadioItem
                key={option}
                value={option}
                onSelect={() => onSortChange(option)}
              >
                {copy.sortBy[option]}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}
