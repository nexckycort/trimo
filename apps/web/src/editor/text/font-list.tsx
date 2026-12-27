import { FONT_CATEGORIES, matchesSearch, toggleBrandFont } from '@trimo/core'
import { useRef, useState } from 'react'
import { toast } from 'sonner'
import DeleteIcon from '~icons/material-symbols/delete-outline'
import StarIcon from '~icons/material-symbols/star'
import StarOutlineIcon from '~icons/material-symbols/star-outline'
import UploadIcon from '~icons/material-symbols/upload'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { strings } from '@/i18n/strings'
import { cn } from '@/lib/utils'
import { reportError } from '@/nexo/nexo'
import { updateBrandKit, useBrandFonts } from '../brand/brand-store'
import { fontStyle, type TextFont } from './fonts'
import {
  importFont,
  removeFont,
  useMyFonts,
  useTextFonts,
} from './my-fonts-store'

type Tab = 'all' | 'favorites' | 'mine' | (typeof FONT_CATEGORIES)[number]

const SAMPLE_LENGTH = 40

export function FontList({
  selected,
  sample,
  onChoose,
  leading,
  disabled,
  className,
}: {
  selected: string
  sample: string
  onChoose: (id: string) => void
  leading?: TextFont
  disabled?: boolean
  className?: string
}) {
  const fonts = useTextFonts()
  const favoriteIds = useBrandFonts()
  const favorites = new Set(favoriteIds)
  const mine = useMyFonts()
  const [tab, setTab] = useState<Tab>('all')
  const [query, setQuery] = useState('')
  const shown = fonts.filter(
    (font) =>
      isInTab(font, tab, favorites) && matchesSearch(font.label, query.trim())
  )
  const rows =
    leading && tab === 'all' && !query.trim() ? [leading, ...shown] : shown
  const preview =
    sample.replace(/\s+/g, ' ').trim().slice(0, SAMPLE_LENGTH) || 'Aa'
  return (
    <div className='flex flex-col gap-2'>
      <Input
        type='search'
        aria-label={strings.fonts.search}
        placeholder={strings.fonts.search}
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        autoComplete='off'
      />
      <ToggleGroup
        type='single'
        aria-label={strings.textStyle.font}
        value={tab}
        onValueChange={(value) => {
          const next = TABS.find((item) => item.id === value)
          if (next) setTab(next.id)
        }}
        className='w-full overflow-x-auto'
      >
        {TABS.map((item) => (
          <ToggleGroupItem key={item.id} value={item.id} className='flex-none'>
            {item.label}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      {tab === 'mine' ? <ImportButton onImported={onChoose} /> : null}
      {rows.length === 0 ? (
        <p className='py-6 text-center text-sm text-muted-foreground'>
          {emptyHint(tab, query)}
        </p>
      ) : (
        <ul
          aria-label={strings.textStyle.font}
          className={cn('flex flex-col', className)}
        >
          {rows.map((font) => (
            <FontRow
              key={font.id}
              font={font}
              sample={preview}
              selected={selected === font.id}
              disabled={disabled ?? false}
              favorite={font === leading ? null : favorites.has(font.id)}
              removable={mine.some((item) => item.id === font.id)}
              onChoose={onChoose}
            />
          ))}
        </ul>
      )}
    </div>
  )
}

function FontRow({
  font,
  sample,
  selected,
  disabled,
  favorite,
  removable,
  onChoose,
}: {
  font: TextFont
  sample: string
  selected: boolean
  disabled: boolean
  favorite: boolean | null
  removable: boolean
  onChoose: (id: string) => void
}) {
  return (
    <li
      className={cn(
        'flex shrink-0 items-center gap-1 border-b [contain-intrinsic-size:auto_3.5rem] [content-visibility:auto]',
        selected && 'bg-muted'
      )}
    >
      <button
        type='button'
        aria-label={font.label}
        aria-pressed={selected}
        disabled={disabled}
        onClick={() => onChoose(font.id)}
        className='flex min-h-14 min-w-0 flex-1 flex-col justify-center rounded-md px-2 text-left outline-none hover:bg-muted focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:opacity-50'
      >
        <span className='truncate text-xl' style={fontStyle(font.id)}>
          {sample}
        </span>
        <span className='truncate text-xs text-muted-foreground'>
          {font.label}
        </span>
      </button>
      {removable ? (
        <Button
          variant='ghost'
          size='icon'
          aria-label={strings.fonts.remove(font.label)}
          onClick={() => void remove(font.id)}
        >
          <DeleteIcon />
        </Button>
      ) : null}
      {favorite === null ? null : (
        <Button
          variant='ghost'
          size='icon'
          aria-pressed={favorite}
          aria-label={
            favorite
              ? strings.fonts.removeFavorite(font.label)
              : strings.fonts.addFavorite(font.label)
          }
          onClick={() =>
            void updateBrandKit((kit) => toggleBrandFont(kit, font.id))
          }
        >
          {favorite ? <StarIcon className='text-tint' /> : <StarOutlineIcon />}
        </Button>
      )}
    </li>
  )
}

function ImportButton({ onImported }: { onImported: (id: string) => void }) {
  const input = useRef<HTMLInputElement>(null)
  return (
    <div className='flex items-center gap-2'>
      <Button
        variant='outline'
        size='sm'
        onClick={() => input.current?.click()}
      >
        <UploadIcon />
        {strings.fonts.import}
      </Button>
      <span className='text-xs text-muted-foreground'>
        {strings.fonts.importHint}
      </span>
      <input
        ref={input}
        type='file'
        accept='.ttf,.otf'
        aria-label={strings.fonts.import}
        className='hidden'
        onChange={(event) => {
          const file = event.currentTarget.files?.[0]
          event.currentTarget.value = ''
          if (file) void pick(file, onImported)
        }}
      />
    </div>
  )
}

const pick = async (file: File, onImported: (id: string) => void) => {
  const result = await importFont(file).catch((error: unknown) => {
    reportError(error, { area: 'font-import' })
    toast.error(strings.fonts.saveFailed)
    return null
  })
  if (!result) return
  if (result._tag === 'Invalid') {
    toast.error(strings.fonts.invalid)
    return
  }
  toast(
    result._tag === 'Duplicate'
      ? strings.fonts.duplicate(result.font.name)
      : strings.fonts.imported(result.font.name)
  )
  onImported(result.font.id)
}

const remove = (id: string) =>
  removeFont(id).catch((error: unknown) => {
    reportError(error, { area: 'font-remove' })
    toast.error(strings.fonts.removeFailed)
  })

const isInTab = (font: TextFont, tab: Tab, favorites: ReadonlySet<string>) => {
  if (tab === 'all') return true
  if (tab === 'favorites') return favorites.has(font.id)
  return font.category === tab
}

const emptyHint = (tab: Tab, query: string) => {
  if (query.trim()) return strings.fonts.noResults
  if (tab === 'favorites') return strings.fonts.noFavorites
  return tab === 'mine' ? strings.fonts.noMine : strings.fonts.noResults
}

const TABS: readonly { id: Tab; label: string }[] = [
  { id: 'all', label: strings.fonts.all },
  { id: 'favorites', label: strings.fonts.favorites },
  { id: 'mine', label: strings.fonts.mine },
  ...FONT_CATEGORIES.map((category) => ({
    id: category,
    label: strings.fonts.categories[category],
  })),
]
