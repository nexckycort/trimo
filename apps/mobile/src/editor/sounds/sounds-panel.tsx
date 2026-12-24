import {
  addAudioClip,
  matchesSearch,
  SOUND_CATEGORIES,
  SOUND_EFFECTS,
  type SoundCategory,
  type SoundEffect,
} from '@trimo/core'
import { Spacing } from '@trimo/theme'
import { randomUUID } from 'expo-crypto'
import * as Haptics from 'expo-haptics'
import { useCallback, useState } from 'react'
import { FlatList, type ListRenderItem, Text, View } from 'react-native'
import { Input } from '@/components/ui/input'
import { toast } from '@/components/ui/toast-store'
import { strings } from '@/i18n/strings'
import { reportError } from '@/lib/nexo'
import { createStyles } from '@/theme/use-theme'
import { type LibraryTab, LibraryTabs } from '../library/library-tabs'
import { useTool } from '../tools/tool-context'
import { toggleFavoriteSound, useFavoriteSounds } from './favorite-sounds-store'
import { importSound } from './sound-asset'
import { SoundRow } from './sound-row'
import { useSoundPreview } from './use-sound-preview'

type SoundTab = 'all' | 'favorites' | SoundCategory

export function SoundsPanel() {
  const styles = useStyles()
  const { edit, playheadUs } = useTool()
  const favorites = useFavoriteSounds((state) => state.favorites)
  const [tab, setTab] = useState<SoundTab>('all')
  const [query, setQuery] = useState('')
  const { playingId, play, stop } = useSoundPreview()
  const shown = SOUND_EFFECTS.filter(
    (sound) =>
      isInTab(sound, tab, favorites) &&
      matchesSearch(strings.sounds.names[sound.id], query.trim())
  )

  const add = useCallback(
    async (sound: SoundEffect) => {
      const atUs = playheadUs.get()
      try {
        const asset = await importSound(sound)
        edit((project) => addAudioClip(project, asset, randomUUID(), atUs))
      } catch (error) {
        reportError(error, { area: 'sound-effect' })
        toast(strings.sounds.failed)
        return
      }
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium)
      toast(strings.sounds.added(strings.sounds.names[sound.id]))
    },
    [edit, playheadUs]
  )

  const renderItem = useCallback<ListRenderItem<SoundEffect>>(
    ({ item }) => (
      <SoundRow
        sound={item}
        playing={playingId === item.id}
        favorite={favorites.includes(item.id)}
        onPlay={play}
        onStop={stop}
        onAdd={add}
        onToggleFavorite={toggleFavoriteSound}
      />
    ),
    [playingId, favorites, play, stop, add]
  )

  return (
    <View style={styles.panel}>
      <Input
        testID='sound-search'
        accessibilityLabel={strings.sounds.search}
        placeholder={strings.sounds.search}
        value={query}
        onChangeText={setQuery}
        autoCorrect={false}
        returnKeyType='search'
        style={styles.search}
      />
      <LibraryTabs tab={tab} tabs={TABS} testID='sound-tab' onChange={setTab} />
      <FlatList
        style={styles.list}
        data={shown}
        keyExtractor={soundKey}
        keyboardShouldPersistTaps='handled'
        keyboardDismissMode='on-drag'
        initialNumToRender={8}
        contentContainerStyle={styles.rows}
        ListEmptyComponent={
          <Text style={styles.empty}>
            {tab === 'favorites' && !query.trim()
              ? strings.sounds.noFavorites
              : strings.sounds.noResults}
          </Text>
        }
        renderItem={renderItem}
      />
    </View>
  )
}

const isInTab = (
  sound: SoundEffect,
  tab: SoundTab,
  favorites: readonly string[]
) => {
  if (tab === 'all') return true
  if (tab === 'favorites') return favorites.includes(sound.id)
  return sound.category === tab
}

const soundKey = (sound: SoundEffect) => sound.id

const TABS: readonly LibraryTab<SoundTab>[] = [
  { id: 'all', label: strings.sounds.all },
  { id: 'favorites', label: strings.sounds.favorites },
  ...SOUND_CATEGORIES.map((category) => ({
    id: category,
    label: strings.sounds.categories[category],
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
