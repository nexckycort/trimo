import {
  applyTextTemplate,
  editLinkedTexts,
  favoriteTextTemplates,
  TEXT_TEMPLATES,
  type TextOverlay,
  type TextTemplate,
  type TextTemplateId,
  textTemplateOf,
} from '@trimo/core'
import { Spacing } from '@trimo/theme'
import * as Haptics from 'expo-haptics'
import { memo, useState } from 'react'
import { FlatList, StyleSheet, View } from 'react-native'
import { strings } from '@/i18n/strings'
import { type LibraryTab, LibraryTabs } from '../library/library-tabs'
import { useSelectedText, useTool } from '../tools/tool-context'
import { SavedTemplates } from './saved-templates'
import { TemplateFavorite } from './template-favorite'
import { TemplateNotice, TemplatesUnavailable } from './template-notice'
import { TEMPLATE_HEIGHT, TemplateTile } from './template-tile'
import { toggleFavorite, useTextTemplateLibrary } from './text-templates-store'

type TemplateTab = 'all' | 'favorites' | 'mine'

export function TextTemplatesPanel() {
  const text = useSelectedText()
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
      <TemplateList
        text={text}
        templates={TEXT_TEMPLATES}
        favorites={file._tag === 'Ok' ? file.library.favorites : null}
      />
    )
  if (file._tag !== 'Ok') return <TemplatesUnavailable reason={file._tag} />
  if (tab === 'mine')
    return <SavedTemplates text={text} templates={file.library.templates} />
  const favorites = favoriteTextTemplates(file.library.favorites)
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

function TemplateList({
  text,
  templates,
  favorites,
}: {
  text: TextOverlay
  templates: readonly TextTemplate[]
  favorites: readonly string[] | null
}) {
  const { edit } = useTool()
  const textId = text.id
  const choose = (templateId: TextTemplateId) => {
    void Haptics.selectionAsync()
    edit((project) =>
      editLinkedTexts(project, textId, (next, id) =>
        applyTextTemplate(next, id, templateId)
      )
    )
  }
  const selected = textTemplateOf(text)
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
  template: TextTemplate
  sample: string
  selected: boolean
  favorite: boolean | null
  onSelect: (templateId: TextTemplateId) => void
}) {
  const label = strings.textTemplates.names[template.id]
  return (
    <View>
      <TemplateTile
        look={template}
        sample={sample}
        label={label}
        selected={selected}
        testID={`text-template-${template.id}`}
        onPress={() => onSelect(template.id)}
      />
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

const templateKey = (template: TextTemplate) => template.id

const TABS: readonly LibraryTab<TemplateTab>[] = [
  { id: 'all', label: strings.textTemplates.all },
  { id: 'favorites', label: strings.textTemplates.favorites },
  { id: 'mine', label: strings.textTemplates.mine },
]

const styles = StyleSheet.create({
  panel: { gap: Spacing.sm, paddingBottom: Spacing.md },
  body: { minHeight: TEMPLATE_HEIGHT, justifyContent: 'center' },
  options: { gap: Spacing.sm, paddingHorizontal: Spacing.lg },
})
