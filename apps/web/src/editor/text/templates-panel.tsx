import {
  applyTextTemplate,
  blockLead,
  blockMembers,
  editLinkedTexts,
  favoriteTextLooks,
  isCaption,
  isDecoration,
  isTextBlockApplied,
  TEXT_DESIGN_CATEGORIES,
  TEXT_DESIGNS,
  TEXT_TEMPLATES,
  type TextDesign,
  type Project,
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
import { edit, select, useProject } from '../editor-store'
import { playheadUs } from '../transport'
import { BlockSample } from './block-sample'
import { applyDesign, layersOfDesign } from './designs'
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

type Category = 'styles' | TextDesign['category']

export function TextTemplatesPanel() {
  const selected = useSelectedText()
  const texts = useProject().texts
  const text =
    selected && isDecoration(selected)
      ? blockLead(blockMembers(texts, selected.id))
      : selected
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
      <Catalogue
        text={text}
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
  const favorites = favoriteTextLooks(file.library.favorites).filter(
    (look) => !isCaption(text) || !isDesign(look)
  )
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

function Catalogue({
  text,
  favorites,
}: {
  text: TextOverlay
  favorites: readonly string[] | null
}) {
  const project = useProject()
  const [category, setCategory] = useState<Category>(
    () => appliedDesign(project, text.id)?.category ?? 'styles'
  )
  if (isCaption(text))
    return (
      <TemplateGrid
        text={text}
        templates={TEXT_TEMPLATES}
        favorites={favorites}
      />
    )
  return (
    <>
      <ToggleGroup
        type='single'
        aria-label={strings.textDesigns.category}
        value={category}
        onValueChange={(value) => {
          const next = CATEGORIES.find((option) => option === value)
          if (next) setCategory(next)
        }}
        className='flex w-full flex-wrap gap-1 border-0 shadow-none'
      >
        {CATEGORIES.map((option) => (
          <ToggleGroupItem
            key={option}
            value={option}
            className='h-7 flex-none rounded-full border px-2.5 text-xs first:rounded-full last:rounded-full'
          >
            {strings.textDesigns.categories[option]}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      <TemplateGrid
        text={text}
        templates={
          category === 'styles'
            ? TEXT_TEMPLATES
            : TEXT_DESIGNS.filter((design) => design.category === category)
        }
        favorites={favorites}
      />
    </>
  )
}

function TemplateGrid({
  text,
  templates,
  favorites,
}: {
  text: TextOverlay
  templates: readonly (TextTemplate | TextDesign)[]
  favorites: readonly string[] | null
}) {
  const project = useProject()
  const starred = favorites && new Set(favorites)
  return (
    <OptionTiles
      label={strings.textTemplates.title}
      value={appliedDesign(project, text.id)?.id ?? textTemplateOf(text) ?? ''}
      onValueChange={(value) => {
        const look = templates.find((option) => option.id === value)
        if (!look) return
        if (isDesign(look)) {
          const timeUs = playheadUs()
          select({ scope: 'text', id: text.id })
          edit((current) => applyDesign(current, text.id, look.id, timeUs))
          return
        }
        edit((current) =>
          editLinkedTexts(current, text.id, (next, id) =>
            applyTextTemplate(next, id, look.id)
          )
        )
      }}
      className={templates.some(isDesign) ? 'grid-cols-2' : ''}
    >
      {templates.map((template) => (
        <div key={template.id} className='relative flex min-w-0 flex-col'>
          <OptionTile value={template.id} label={nameOf(template)}>
            {isDesign(template) ? (
              <BlockSample layers={layersOfDesign(template.id)} />
            ) : (
              <TemplateSample look={template} words={text.text} />
            )}
          </OptionTile>
          {starred ? (
            <FavoriteStar look={template} favorite={starred.has(template.id)} />
          ) : null}
        </div>
      ))}
    </OptionTiles>
  )
}

function FavoriteStar({
  look,
  favorite,
}: {
  look: TextTemplate | TextDesign
  favorite: boolean
}) {
  const name = nameOf(look)
  const label = favorite
    ? strings.textTemplates.removeFavorite(name)
    : strings.textTemplates.addFavorite(name)
  return (
    <button
      type='button'
      aria-label={label}
      aria-pressed={favorite}
      title={label}
      onClick={() => void toggleFavorite(look.id)}
      className='absolute top-1.5 right-1.5 flex size-5 items-center justify-center rounded-full bg-scrim text-media-foreground outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 [&_svg]:size-3.5'
    >
      {favorite ? <StarIcon /> : <StarOutlineIcon />}
    </button>
  )
}

const isDesign = (look: TextTemplate | TextDesign): look is TextDesign =>
  'layers' in look

const nameOf = (look: TextTemplate | TextDesign) =>
  isDesign(look)
    ? strings.textDesigns.names[look.id]
    : strings.textTemplates.names[look.id]

const appliedDesign = (project: Project, textId: string) => {
  const members = blockMembers(project.texts, textId)
  return TEXT_DESIGNS.find((design) =>
    isTextBlockApplied(members, layersOfDesign(design.id))
  )
}

const CATEGORIES: readonly Category[] = ['styles', ...TEXT_DESIGN_CATEGORIES]

const TABS: readonly { id: Tab; label: string }[] = [
  { id: 'all', label: strings.textTemplates.all },
  { id: 'favorites', label: strings.textTemplates.favorites },
  { id: 'mine', label: strings.textTemplates.mine },
]
