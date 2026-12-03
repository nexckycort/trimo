import type { TextOverlay, TextStyle } from '@trimo/core'
import * as Haptics from 'expo-haptics'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { Colors, Spacing } from '@/constants/theme'
import { strings } from '@/i18n/strings'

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

export function TextStyleOptions({
  text,
  onChange,
}: {
  text: TextOverlay
  onChange: (style: TextStyle) => void
}) {
  const choose = (style: TextStyle) => {
    void Haptics.selectionAsync()
    onChange(style)
  }
  return (
    <View style={styles.row}>
      <View style={styles.group}>
        {COLORS.map((color) => (
          <Pressable
            key={color.key}
            accessibilityRole='button'
            accessibilityLabel={strings.text.colors[color.key]}
            accessibilityState={{ selected: text.color === color.hex }}
            hitSlop={4}
            onPress={() => choose({ color: color.hex })}
            style={[
              styles.swatch,
              swatches[color.key],
              text.color === color.hex ? styles.chosen : null,
            ]}
          />
        ))}
      </View>
      <View style={styles.group}>
        {SIZES.map((size) => (
          <Pressable
            key={size.key}
            accessibilityRole='button'
            accessibilityLabel={strings.text.sizes[size.key].label}
            accessibilityState={{ selected: text.size === size.value }}
            hitSlop={4}
            onPress={() => choose({ size: size.value })}
            style={[
              styles.size,
              text.size === size.value ? styles.sizeChosen : null,
            ]}
          >
            <Text style={styles.sizeLabel}>
              {strings.text.sizes[size.key].short}
            </Text>
          </Pressable>
        ))}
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
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  group: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  swatch: {
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  chosen: { borderWidth: 3, borderColor: Colors.primary },
  size: {
    width: 30,
    height: 28,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sizeChosen: { backgroundColor: Colors.primary },
  sizeLabel: { color: Colors.text, fontSize: 13, fontWeight: '600' },
})
