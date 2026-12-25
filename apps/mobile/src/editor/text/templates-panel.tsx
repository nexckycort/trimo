import {
  applyTextTemplate,
  blockLead,
  editLinkedTexts,
  favoriteTextLooks,
  isCaption,
  isDecoration,
  isTextBlockApplied,
  TEXT_DESIGN_CATEGORIES,
  TEXT_DESIGNS,
  TEXT_TEMPLATES,
  type TextDesign,
  type TextOverlay,
  type TextTemplate,
  textTemplateOf,
} from '@trimo/core'
import { Spacing } from '@trimo/theme'
import * as Haptics from 'expo-haptics'
import { memo, useState } from 'react'
import { FlatList, StyleSheet, View } from 'react-native'
import { strings } from '@/i18n/strings'
import { type LibraryTab, LibraryTabs } from '../library/library-tabs'
import { useSelectedText, useTool } from '../tools/tool-context'
import { BlockTile } from './block-tile'
import { applyDesign, layersOfDesign } from './designs'
import { SavedTemplates } from './saved-templates'
import { TemplateFavorite } from './template-favorite'
import { TemplateNotice, TemplatesUnavailable } from './template-notice'
import { TEMPLATE_HEIGHT, TemplateTile } from './template-tile'
import { toggleFavorite, useTextTemplateLibrary } from './text-templates-store'
import { useBlockMembers } from './use-block-members'

type Category = 'styles' | TextDesign['category']

type Look = TextTemplate | TextDesign

type TemplateTab = 'all' | 'favorites' | 'mine'

export function TextTemplatesPanel() {
  const selected = useSelectedText()
  const members = useBlockMembers(selected?.id ?? null)
  const text =
    selected && isDecoration(selected) ? blockLead(members) : selected
  if (!text) return null
  return <TemplateLibrary text={text} />
}

function TemplateLibrary({ text }: { text: TextOverlay }) {
  const [tab, setTab] = useState<TemplateTab>('all')
  return (
    <View style={styles.panel}>
      <LibraryTabs
        tab={tab}
        tabs={TABS}
        testID='text-template-tab'
        onChange={setTab}
      />
      <View style={styles.body}>
        <TabTemplates tab={tab} text={text} />
      </View>
    </View>
  )
}

function TabTemplates({ tab, text }: { tab: TemplateTab; text: TextOverlay }) {
  const file = useTextTemplateLibrary()
  if (tab === 'all')
    return (
      <Catalogue
        text={text}
        favorites={file._tag === 'Ok' ? file.library.favorites : null}
      />
    )
  if (file._tag !== 'Ok') return <TemplatesUnavailable reason={file._tag} />
  if (tab === 'mine')
    return <SavedTemplates text={text} templates={file.library.templates} />
  const favorites = favoriteTextLooks(file.library.favorites).filter(
    (look) => !isCaption(text) || !isDesign(look)
  )
  if (favorites.length === 0)
    return <TemplateNotice message={strings.textTemplates.noFavorites} />
  return (
    <TemplateList
      text={text}
      templates={favorites}
      favorites={file.library.favorites}
    />
  )
}

function Catalogue({
  text,
  favorites,
}: {
  text: TextOverlay
  favorites: readonly string[] | null
}) {
  const members = useBlockMembers(text.id)
  const [category, setCategory] = useState<Category>(
    () => appliedDesign(members)?.category ?? 'styles'
  )
  if (isCaption(text))
    return (
      <TemplateList
        text={text}
        templates={TEXT_TEMPLATES}
        favorites={favorites}
      />
    )
  return (
    <View style={styles.catalogue}>
      <LibraryTabs
        tab={category}
        tabs={CATEGORIES}
        testID='text-design-category'
        onChange={setCategory}
      />
      <TemplateList
        key={category}
        text={text}
        templates={
          category === 'styles'
            ? TEXT_TEMPLATES
            : TEXT_DESIGNS.filter((design) => design.category === category)
        }
        favorites={favorites}
      />
    </View>
  )
}

function TemplateList({
  text,
  templates,
  favorites,
}: {
  text: TextOverlay
  templates: readonly Look[]
  favorites: readonly string[] | null
}) {
  const members = useBlockMembers(text.id)
  const { edit, playheadUs, select } = useTool()
  const textId = text.id
  const choose = (look: Look) => {
    void Haptics.selectionAsync()
    if (isDesign(look)) {
      const timeUs = playheadUs.get()
      select({ scope: 'text', id: textId })
      edit((current) => applyDesign(current, textId, look.id, timeUs))
      return
    }
    edit((current) =>
      editLinkedTexts(current, textId, (next, id) =>
        applyTextTemplate(next, id, look.id)
      )
    )
  }
  const selected = appliedDesign(members)?.id ?? textTemplateOf(text)
  return (
    <FlatList
      horizontal
      data={templates}
      keyExtractor={templateKey}
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.options}
      renderItem={({ item }) => (
        <TemplateOption
          template={item}
          sample={text.text}
          selected={item.id === selected}
          favorite={favorites && favorites.includes(item.id)}
          onSelect={choose}
        />
      )}
    />
  )
}

const TemplateOption = memo(function TemplateOption({
  template,
  sample,
  selected,
  favorite,
  onSelect,
}: {
  template: Look
  sample: string
  selected: boolean
  favorite: boolean | null
  onSelect: (look: Look) => void
}) {
  const label = isDesign(template)
    ? strings.textDesigns.names[template.id]
    : strings.textTemplates.names[template.id]
  const tile = {
    label,
    selected,
    testID: `text-template-${template.id}`,
    onPress: () => onSelect(template),
  }
  return (
    <View>
      {isDesign(template) ? (
        <BlockTile layers={layersOfDesign(template.id)} {...tile} />
      ) : (
        <TemplateTile look={template} sample={sample} {...tile} />
      )}
      {favorite === null ? null : (
        <TemplateFavorite
          label={label}
          favorite={favorite}
          testID={`text-template-${template.id}-favorite`}
          onToggle={() => toggleFavorite(template.id)}
        />
      )}
    </View>
  )
})

const templateKey = (template: Look) => template.id

const isDesign = (look: Look): look is TextDesign => 'layers' in look

const appliedDesign = (members: readonly TextOverlay[]) =>
  TEXT_DESIGNS.find((design) =>
    isTextBlockApplied(members, layersOfDesign(design.id))
  )

const CATEGORIES: readonly LibraryTab<Category>[] = (
  ['styles', ...TEXT_DESIGN_CATEGORIES] as const
).map((id) => ({ id, label: strings.textDesigns.categories[id] }))

const TABS: readonly LibraryTab<TemplateTab>[] = [
  { id: 'all', label: strings.textTemplates.all },
  { id: 'favorites', label: strings.textTemplates.favorites },
  { id: 'mine', label: strings.textTemplates.mine },
]

const styles = StyleSheet.create({
  panel: { gap: Spacing.sm, paddingBottom: Spacing.md },
  body: { minHeight: TEMPLATE_HEIGHT, justifyContent: 'center' },
  catalogue: { gap: Spacing.sm },
  options: { gap: Spacing.sm, paddingHorizontal: Spacing.lg },
})
