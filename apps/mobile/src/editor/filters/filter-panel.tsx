import {
  FILTER_KINDS,
  type FilterKind,
  setClipFilter,
  setFilterForAllClips,
} from '@trimo/core'
import * as Haptics from 'expo-haptics'
import { SymbolView } from 'expo-symbols'
import { FlatList, StyleSheet, View } from 'react-native'
import { Button, ButtonText } from '@/components/ui/button'
import { Colors, Spacing } from '@/constants/theme'
import { strings } from '@/i18n/strings'
import { useSelectedClip, useTool } from '../tools/tool-context'
import { FilterOption } from './filter-option'

export function FilterPanel() {
  const clip = useSelectedClip()
  const { edit } = useTool()
  if (!clip) return null
  const value = clip.filter
  const choose = (filter: FilterKind | null) => {
    void Haptics.selectionAsync()
    edit((project) => setClipFilter(project, clip.id, filter))
  }
  return (
    <View style={styles.panel}>
      <FlatList
        horizontal
        data={OPTIONS}
        extraData={value}
        keyExtractor={optionKey}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.options}
        renderItem={({ item }) => (
          <FilterOption
            label={
              item === null ? strings.filters.none : strings.filters.kinds[item]
            }
            selected={value === item}
            onPress={() => choose(item)}
          >
            {item === null ? (
              <SymbolView
                name={{ ios: 'circle.slash', android: 'block', web: 'block' }}
                size={18}
                tintColor={Colors.textSecondary}
              />
            ) : (
              <View style={swatches[item]} />
            )}
          </FilterOption>
        )}
      />
      <View style={styles.footer}>
        <Button
          variant='outline'
          size='sm'
          onPress={() =>
            edit((project) => setFilterForAllClips(project, value))
          }
        >
          <ButtonText>{strings.filters.applyToAll}</ButtonText>
        </Button>
      </View>
    </View>
  )
}

const OPTIONS = [null, ...FILTER_KINDS]

const optionKey = (option: FilterKind | null) => option ?? 'none'

const swatch = (from: string, to: string) => ({
  ...StyleSheet.absoluteFill,
  backgroundImage: `linear-gradient(135deg, ${from}, ${to})`,
})

const swatches = StyleSheet.create({
  mono: swatch('#EDEDED', '#2E2E2E'),
  sepia: swatch('#EAD6AE', '#5E4126'),
  vivid: swatch('#FF3D7F', '#2F6BFF'),
  warm: swatch('#FFD08A', '#D2502A'),
  cool: swatch('#A6DCFF', '#2850C8'),
  fade: swatch('#D8D2DE', '#7C7886'),
})

const styles = StyleSheet.create({
  panel: { gap: Spacing.sm, paddingBottom: Spacing.md },
  options: { paddingHorizontal: Spacing.sm },
  footer: { flexDirection: 'row', paddingHorizontal: Spacing.lg },
})
