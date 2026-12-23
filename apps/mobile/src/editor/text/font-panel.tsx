import {
  FONT_CATEGORIES,
  type FontCategory,
  isImportedFont,
  matchesSearch,
  styleLinkedTexts,
  type TextOverlay,
  toggleBrandFont,
} from '@trimo/core'
import { Spacing } from '@trimo/theme'
import * as Haptics from 'expo-haptics'
import { useCallback, useState } from 'react'
import { FlatList, type ListRenderItem, Text, View } from 'react-native'
import { updateBrandKit, useBrandKit } from '@/brand/brand-store'
import { Input } from '@/components/ui/input'
import { toast } from '@/components/ui/toast-store'
import { strings } from '@/i18n/strings'
import { reportError } from '@/lib/nexo'
import { createStyles } from '@/theme/use-theme'
import { type LibraryTab, LibraryTabs } from '../library/library-tabs'
import { useSelectedText, useTool } from '../tools/tool-context'
import { FontRow } from './font-row'
import { type TextFont, useTextFonts, withFont } from './fonts'
import { ImportFontButton } from './import-font-button'
import { removeFont, useMyFonts } from './my-fonts-store'

type FontTab = 'all' | 'favorites' | 'mine' | FontCategory

const SAMPLE_LENGTH = 40

export function FontPanel() {
  const text = useSelectedText()
  if (!text) return null
  return <FontLibrary text={text} />
}

function FontLibrary({ text }: { text: TextOverlay }) {
  const styles = useStyles()
  const { edit } = useTool()
  const fonts = useTextFonts()
  const favorites = useBrandKit((kit) => kit.fonts)
  const mine = useMyFonts((state) => state.fonts)
  const [tab, setTab] = useState<FontTab>('all')
  const [query, setQuery] = useState('')
  const shown = fonts.filter(
    (font) =>
      isInTab(font, tab, favorites) && matchesSearch(font.label, query.trim())
  )
  const textId = text.id
  const sample =
    text.text.replace(/\s+/g, ' ').trim().slice(0, SAMPLE_LENGTH) || 'Aa'

  const choose = useCallback(
    (font: string) => {
      void Haptics.selectionAsync()
      edit((project) =>
        styleLinkedTexts(withFont(project, font), textId, { font })
      )
    },
    [edit, textId]
  )

  const renderItem = useCallback<ListRenderItem<TextFont>>(
    ({ item }) => (
      <FontRow
        id={item.id}
        label={item.label}
        sample={sample}
        selected={text.font === item.id}
        favorite={favorites.includes(item.id)}
        removable={
          isImportedFont(item.id) && mine.some((font) => font.id === item.id)
        }
        onChoose={choose}
        onToggleFavorite={toggleFavorite}
        onRemove={remove}
      />
    ),
    [sample, text.font, favorites, mine, choose]
  )

  return (
    <View style={styles.panel}>
      <Input
        testID='font-search'
        accessibilityLabel={strings.fonts.search}
        placeholder={strings.fonts.search}
        value={query}
        onChangeText={setQuery}
        autoCorrect={false}
        returnKeyType='search'
        style={styles.search}
      />
      <LibraryTabs tab={tab} tabs={TABS} testID='font-tab' onChange={setTab} />
      <FlatList
        style={styles.list}
        data={shown}
        keyExtractor={fontKey}
        keyboardShouldPersistTaps='handled'
        keyboardDismissMode='on-drag'
        initialNumToRender={8}
        windowSize={5}
        contentContainerStyle={styles.rows}
        ListHeaderComponent={
          tab === 'mine' ? <ImportFontButton onImported={choose} /> : undefined
        }
        ListEmptyComponent={
          <Text style={styles.empty}>{emptyHint(tab, query)}</Text>
        }
        renderItem={renderItem}
      />
    </View>
  )
}

const isInTab = (
  font: TextFont,
  tab: FontTab,
  favorites: readonly string[]
) => {
  if (tab === 'all') return true
  if (tab === 'favorites') return favorites.includes(font.id)
  return font.category === tab
}

const emptyHint = (tab: FontTab, query: string) => {
  if (query.trim()) return strings.fonts.noResults
  if (tab === 'favorites') return strings.fonts.noFavorites
  return tab === 'mine' ? strings.fonts.noMine : strings.fonts.noResults
}

const toggleFavorite = (font: string) =>
  updateBrandKit((kit) => toggleBrandFont(kit, font))

const remove = (font: string) => {
  void removeFont(font).catch((error: unknown) => {
    reportError(error, { area: 'font-remove' })
    toast(strings.fonts.removeFailed)
  })
}

const fontKey = (font: TextFont) => font.id

const TABS: readonly LibraryTab<FontTab>[] = [
  { id: 'all', label: strings.fonts.all },
  { id: 'favorites', label: strings.fonts.favorites },
  { id: 'mine', label: strings.fonts.mine },
  ...FONT_CATEGORIES.map((category) => ({
    id: category,
    label: strings.fonts.categories[category],
  })),
]

const useStyles = createStyles((colors) => ({
  panel: { flex: 1, gap: Spacing.sm },
  search: { marginHorizontal: Spacing.lg },
  list: { flex: 1 },
  rows: { paddingHorizontal: Spacing.lg, paddingBottom: Spacing.md },
  empty: {
    paddingVertical: Spacing.xl,
    textAlign: 'center',
    color: colors.mutedForeground,
    fontSize: 13,
  },
}))
