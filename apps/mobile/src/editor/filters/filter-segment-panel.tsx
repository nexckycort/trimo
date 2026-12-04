import {
  FILTER_KINDS,
  type FilterKind,
  setFilterSegmentIntensity,
  setFilterSegmentKind,
} from '@trimo/core'
import * as Haptics from 'expo-haptics'
import { FlatList, StyleSheet, View } from 'react-native'
import { Spacing } from '@/constants/theme'
import { strings } from '@/i18n/strings'
import { IntensitySlider } from '../look/intensity-slider'
import { useSelectedFilter, useTool } from '../tools/tool-context'
import { FilterOption } from './filter-option'
import { FilterSwatch } from './filter-swatch'

export function FilterSegmentPanel() {
  const filter = useSelectedFilter()
  const { edit } = useTool()
  if (!filter) return null
  const choose = (kind: FilterKind) => {
    void Haptics.selectionAsync()
    edit((project) => setFilterSegmentKind(project, filter.id, kind))
  }
  return (
    <View style={styles.panel}>
      <FlatList
        horizontal
        data={FILTER_KINDS}
        extraData={filter.kind}
        keyExtractor={kindKey}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.options}
        renderItem={({ item }) => (
          <FilterOption
            label={strings.filters.kinds[item]}
            selected={item === filter.kind}
            onPress={() => choose(item)}
          >
            <FilterSwatch kind={item} />
          </FilterOption>
        )}
      />
      <View style={styles.footer}>
        <IntensitySlider
          label={strings.filters.intensity}
          value={filter.intensity}
          onCommit={(intensity) =>
            edit((project) =>
              setFilterSegmentIntensity(project, filter.id, intensity)
            )
          }
        />
      </View>
    </View>
  )
}

const kindKey = (kind: FilterKind) => kind

const styles = StyleSheet.create({
  panel: { gap: Spacing.sm, paddingBottom: Spacing.md },
  options: { paddingHorizontal: Spacing.sm },
  footer: { flexDirection: 'row', paddingHorizontal: Spacing.lg },
})
