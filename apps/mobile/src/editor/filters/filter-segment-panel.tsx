import { setFilterSegmentIntensity, setFilterSegmentKind } from '@trimo/core'
import { Spacing } from '@trimo/theme'
import { StyleSheet, View } from 'react-native'
import { strings } from '@/i18n/strings'
import { IntensitySlider } from '../look/intensity-slider'
import { useSelectedFilter, useTool } from '../tools/tool-context'
import { FilterPicker } from './filter-picker'

export function FilterSegmentPanel() {
  const filter = useSelectedFilter()
  const { edit } = useTool()
  if (!filter) return null
  return (
    <View style={styles.panel}>
      <FilterPicker
        selected={{ kind: filter.kind }}
        allowNone={false}
        onChoose={(kind) => {
          if (kind)
            edit((project) => setFilterSegmentKind(project, filter.id, kind))
        }}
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

const styles = StyleSheet.create({
  panel: { flexShrink: 1, gap: Spacing.sm, paddingBottom: Spacing.md },
  footer: { flexDirection: 'row', paddingHorizontal: Spacing.lg },
})
