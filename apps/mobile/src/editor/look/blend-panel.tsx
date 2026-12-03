import { BlendMode, setOverlayBlend } from '@trimo/core'
import { ScrollView, StyleSheet } from 'react-native'
import {
  ToggleGroup,
  ToggleGroupItem,
  ToggleGroupItemText,
} from '@/components/ui/toggle-group'
import { Spacing } from '@/constants/theme'
import { strings } from '@/i18n/strings'
import { useSelectedOverlay, useTool } from '../tools/tool-context'

export function BlendPanel() {
  const overlay = useSelectedOverlay()
  const { edit } = useTool()
  if (!overlay) return null
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.options}
    >
      <ToggleGroup
        type='single'
        value={overlay.blend ?? 'normal'}
        accessibilityLabel={strings.look.blend}
        onValueChange={(value) => {
          const blend = BlendMode.literals.find((mode) => mode === value)
          if (blend)
            edit((project) => setOverlayBlend(project, overlay.id, blend))
        }}
      >
        {BlendMode.literals.map((mode) => (
          <ToggleGroupItem
            key={mode}
            value={mode}
            accessibilityLabel={strings.look.blends[mode]}
          >
            <ToggleGroupItemText>
              {strings.look.blends[mode]}
            </ToggleGroupItemText>
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  options: { paddingHorizontal: Spacing.lg, paddingBottom: Spacing.md },
})
