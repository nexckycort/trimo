import { useSelector } from '@tanstack/react-store'
import {
  addAudioClip,
  matchesSearch,
  SOUND_CATEGORIES,
  SOUND_EFFECTS,
  type SoundCategory,
  type SoundEffect,
  US_PER_SECOND,
} from '@trimo/core'
import { useState } from 'react'
import { toast } from 'sonner'
import AddIcon from '~icons/material-symbols/add'
import PlayIcon from '~icons/material-symbols/play-arrow'
import StarIcon from '~icons/material-symbols/star'
import StarOutlineIcon from '~icons/material-symbols/star-outline'
import StopIcon from '~icons/material-symbols/stop'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { strings } from '@/i18n/strings'
import { reportError } from '@/nexo/nexo'
import { edit, editorStore } from '../editor-store'
import { playheadUs } from '../transport'
import { favoriteSounds, toggleFavoriteSound } from './favorite-sounds-store'
import { soundMedia } from './sounds'
import { useSoundPreview } from './use-sound-preview'

type Tab = 'all' | 'favorites' | SoundCategory

export function SoundsPanel() {
  const saved = useSelector(favoriteSounds, (state) => state.favorites)
  const [tab, setTab] = useState<Tab>('all')
  const [query, setQuery] = useState('')
  const preview = useSoundPreview()
  const favorites = new Set(saved)
  const shown = SOUND_EFFECTS.filter(
    (sound) =>
      isInTab(sound, tab, favorites) &&
      matchesSearch(strings.sounds.names[sound.id], query.trim())
  )
  return (
    <div className='flex flex-col gap-2'>
      <Input
        type='search'
        aria-label={strings.sounds.search}
        placeholder={strings.sounds.search}
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        autoComplete='off'
      />
      <ToggleGroup
        type='single'
        aria-label={strings.sounds.title}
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
      {shown.length === 0 ? (
        <p className='py-6 text-center text-sm text-muted-foreground'>
          {tab === 'favorites' && !query.trim()
            ? strings.sounds.noFavorites
            : strings.sounds.noResults}
        </p>
      ) : (
        <ul aria-label={strings.sounds.title} className='flex flex-col'>
          {shown.map((sound) => (
            <SoundRow
              key={sound.id}
              sound={sound}
              playing={preview.playingId === sound.id}
              favorite={favorites.has(sound.id)}
              onPlay={() => preview.play(sound.id)}
              onStop={preview.stop}
            />
          ))}
        </ul>
      )}
    </div>
  )
}

function SoundRow({
  sound,
  playing,
  favorite,
  onPlay,
  onStop,
}: {
  sound: SoundEffect
  playing: boolean
  favorite: boolean
  onPlay: () => void
  onStop: () => void
}) {
  const name = strings.sounds.names[sound.id]
  return (
    <li className='flex items-center gap-1 border-b py-1'>
      <Button
        variant='ghost'
        size='icon'
        aria-label={
          playing ? strings.sounds.stop(name) : strings.sounds.play(name)
        }
        onClick={playing ? onStop : onPlay}
      >
        {playing ? <StopIcon /> : <PlayIcon />}
      </Button>
      <span className='min-w-0 flex-1 truncate text-sm'>{name}</span>
      <span className='shrink-0 text-xs text-muted-foreground tabular-nums'>
        {(sound.durationUs / US_PER_SECOND).toFixed(1)} s
      </span>
      <Button
        variant='ghost'
        size='icon'
        aria-pressed={favorite}
        aria-label={
          favorite
            ? strings.sounds.removeFavorite(name)
            : strings.sounds.addFavorite(name)
        }
        onClick={() => toggleFavoriteSound(sound.id)}
      >
        {favorite ? <StarIcon className='text-tint' /> : <StarOutlineIcon />}
      </Button>
      <Button
        variant='ghost'
        size='icon'
        aria-label={strings.sounds.add(name)}
        onClick={() => void add(sound)}
      >
        <AddIcon />
      </Button>
    </li>
  )
}

const add = async (sound: SoundEffect) => {
  const atUs = playheadUs()
  const projectId = editorStore.state.history.present.id
  const asset = await soundMedia(sound).catch((error: unknown) => {
    reportError(error, { area: 'sound-effect' })
    toast.error(strings.sounds.failed)
    return null
  })
  if (!asset || editorStore.state.history.present.id !== projectId) return
  const clipId = crypto.randomUUID()
  edit((project) => addAudioClip(project, asset, clipId, atUs))
  toast(strings.sounds.added(strings.sounds.names[sound.id]))
}

const isInTab = (
  sound: SoundEffect,
  tab: Tab,
  favorites: ReadonlySet<string>
) => {
  if (tab === 'all') return true
  if (tab === 'favorites') return favorites.has(sound.id)
  return sound.category === tab
}

const TABS: readonly { id: Tab; label: string }[] = [
  { id: 'all', label: strings.sounds.all },
  { id: 'favorites', label: strings.sounds.favorites },
  ...SOUND_CATEGORIES.map((category) => ({
    id: category,
    label: strings.sounds.categories[category],
  })),
]
