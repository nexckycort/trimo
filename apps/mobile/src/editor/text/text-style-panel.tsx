import { setTextPlacementAt, styleText, type TextStyle } from '@trimo/core'
import * as Haptics from 'expo-haptics'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { Switch } from '@/components/ui/switch'
import {
  ToggleGroup,
  ToggleGroupItem,
  ToggleGroupItemText,
} from '@/components/ui/toggle-group'
import { Colors, Spacing } from '@/constants/theme'
import { strings } from '@/i18n/strings'
import { useSelectedText, useTool } from '../tools/tool-context'

const COLORS = [
  { key: 'white', hex: '#ffffff' },
  { key: 'black', hex: '#000000' },
  { key: 'yellow', hex: '#ffd60a' },
  { key: 'red', hex: '#ff453a' },
  { key: 'blue', hex: '#0a84ff' },
] as const

const SIZES = [
  { key: 'small', value: 0.045 },
  { key: 'medium', value: 0.06 },
  { key: 'large', value: 0.09 },
] as const

export const useRestyleText = () => {
  const { edit, playheadUs } = useTool()
  return (textId: string, style: TextStyle) => {
    const timeUs = playheadUs.get()
    edit((current) =>
      style.size === undefined
        ? styleText(current, textId, style)
        : setTextPlacementAt(current, textId, timeUs, { size: style.size })
    )
  }
}

export function TextStylePanel() {
  const text = useSelectedText()
  const restyle = useRestyleText()
  if (!text) return null
  const size = SIZES.find((candidate) => candidate.value === text.size)
  return (
    <View style={styles.panel}>
      <View style={styles.row}>
        {COLORS.map((color) => (
          <Pressable
            key={color.key}
            accessibilityRole='radio'
            accessibilityLabel={strings.text.colors[color.key]}
            accessibilityState={{ checked: text.color === color.hex }}
            hitSlop={8}
            onPress={() => {
              void Haptics.selectionAsync()
              restyle(text.id, { color: color.hex })
            }}
            style={[
              styles.swatch,
              swatches[color.key],
              text.color === color.hex ? styles.chosen : null,
            ]}
          />
        ))}
      </View>
      <View style={styles.row}>
        <ToggleGroup
          type='single'
          value={size?.key ?? ''}
          accessibilityLabel={strings.text.size}
          onValueChange={(key) => {
            const next = SIZES.find((candidate) => candidate.key === key)
            if (next) restyle(text.id, { size: next.value })
          }}
        >
          {SIZES.map((option) => (
            <ToggleGroupItem
              key={option.key}
              value={option.key}
              accessibilityLabel={strings.text.sizes[option.key].label}
            >
              <ToggleGroupItemText>
                {strings.text.sizes[option.key].short}
              </ToggleGroupItemText>
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        <View style={styles.background}>
          <Text style={styles.label} maxFontSizeMultiplier={1.5}>
            {strings.text.background}
          </Text>
          <Switch
            checked={text.background}
            accessibilityLabel={strings.text.background}
            onCheckedChange={(background) => restyle(text.id, { background })}
          />
        </View>
      </View>
    </View>
  )
}

const swatches = StyleSheet.create({
  white: { backgroundColor: '#ffffff' },
  black: { backgroundColor: '#000000' },
  yellow: { backgroundColor: '#ffd60a' },
  red: { backgroundColor: '#ff453a' },
  blue: { backgroundColor: '#0a84ff' },
})

const styles = StyleSheet.create({
  panel: {
    gap: Spacing.sm,
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing.md,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 44,
  },
  swatch: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  chosen: { borderWidth: 3, borderColor: Colors.primary },
  background: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  label: { color: Colors.text, fontSize: 14, fontWeight: '600' },
})
