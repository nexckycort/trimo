import {
  applyTextTemplate,
  editLinkedTexts,
  favoriteTextTemplates,
  TEXT_TEMPLATES,
  type TextOverlay,
  type TextTemplate,
  textTemplateOf,
} from '@trimo/core'
import { useState } from 'react'
import StarIcon from '~icons/material-symbols/star'
import StarOutlineIcon from '~icons/material-symbols/star-outline'
import { Button } from '@/components/ui/button'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { strings } from '@/i18n/strings'
import { edit } from '../editor-store'
import { OptionTile, OptionTiles } from './option-tiles'
import { SavedTemplates } from './saved-templates'
import { useSelectedText } from './selected-text'
import { TemplateSample } from './template-sample'
import {
  startOver,
  toggleFavorite,
  useTextTemplateLibrary,
} from './text-templates-store'

type Tab = 'all' | 'favorites' | 'mine'

export function TextTemplatesPanel() {
  const text = useSelectedText()
  if (!text) return null
  return <TemplateLibrary text={text} />
}

export function TemplateLibrary({ text }: { text: TextOverlay }) {
  const [tab, setTab] = useState<Tab>('all')
  return (
    <div className='flex flex-col gap-2'>
      <ToggleGroup
        type='single'
        aria-label={strings.textTemplates.title}
        value={tab}
        onValueChange={(value) => {
          const next = TABS.find((item) => item.id === value)
          if (next) setTab(next.id)
        }}
        className='w-full'
      >
        {TABS.map((item) => (
          <ToggleGroupItem key={item.id} value={item.id}>
            {item.label}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      <TabTemplates tab={tab} text={text} />
    </div>
  )
}

function TabTemplates({ tab, text }: { tab: Tab; text: TextOverlay }) {
  const file = useTextTemplateLibrary()
  if (tab === 'all')
    return (
      <TemplateGrid
        text={text}
        templates={TEXT_TEMPLATES}
        favorites={file._tag === 'Ok' ? file.library.favorites : null}
      />
    )
  if (file._tag === 'Loading') return null
  if (file._tag === 'FromNewerVersion')
    return <Notice message={strings.textTemplates.newerVersion} />
  if (file._tag === 'Corrupt')
    return (
      <>
        <Notice message={strings.textTemplates.corrupt} />
        <Button
          variant='outline'
          size='sm'
          className='self-center'
          onClick={() => void startOver()}
        >
          {strings.textTemplates.startOver}
        </Button>
      </>
    )
  if (tab === 'mine')
    return <SavedTemplates text={text} templates={file.library.templates} />
  const favorites = favoriteTextTemplates(file.library.favorites)
  if (favorites.length === 0)
    return <Notice message={strings.textTemplates.noFavorites} />
  return (
    <TemplateGrid
      text={text}
      templates={favorites}
      favorites={file.library.favorites}
    />
  )
}

function Notice({ message }: { message: string }) {
  return (
    <p className='py-4 text-center text-sm text-muted-foreground'>{message}</p>
  )
}

function TemplateGrid({
  text,
  templates,
  favorites,
}: {
  text: TextOverlay
  templates: readonly TextTemplate[]
  favorites: readonly string[] | null
}) {
  const starred = favorites && new Set(favorites)
  return (
    <OptionTiles
      label={strings.textTemplates.title}
      value={textTemplateOf(text) ?? ''}
      onValueChange={(value) => {
        const template = TEXT_TEMPLATES.find((option) => option.id === value)
        if (!template) return
        edit((project) =>
          editLinkedTexts(project, text.id, (next, id) =>
            applyTextTemplate(next, id, template.id)
          )
        )
      }}
    >
      {templates.map((template) => (
        <div key={template.id} className='relative flex min-w-0 flex-col'>
          <OptionTile
            value={template.id}
            label={strings.textTemplates.names[template.id]}
          >
            <TemplateSample look={template} words={text.text} />
          </OptionTile>
          {starred ? (
            <FavoriteStar
              id={template.id}
              favorite={starred.has(template.id)}
            />
          ) : null}
        </div>
      ))}
    </OptionTiles>
  )
}

function FavoriteStar({
  id,
  favorite,
}: {
  id: TextTemplate['id']
  favorite: boolean
}) {
  const name = strings.textTemplates.names[id]
  const label = favorite
    ? strings.textTemplates.removeFavorite(name)
    : strings.textTemplates.addFavorite(name)
  return (
    <button
      type='button'
      aria-label={label}
      aria-pressed={favorite}
      title={label}
      onClick={() => void toggleFavorite(id)}
      className='absolute top-1.5 right-1.5 flex size-5 items-center justify-center rounded-full bg-scrim text-media-foreground outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 [&_svg]:size-3.5'
    >
      {favorite ? <StarIcon /> : <StarOutlineIcon />}
    </button>
  )
}

const TABS: readonly { id: Tab; label: string }[] = [
  { id: 'all', label: strings.textTemplates.all },
  { id: 'favorites', label: strings.textTemplates.favorites },
  { id: 'mine', label: strings.textTemplates.mine },
]
