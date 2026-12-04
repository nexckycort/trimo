import { setTextPlacementAt, styleText, type TextStyle } from '@trimo/core'
import * as Haptics from 'expo-haptics'
import type { SymbolViewProps } from 'expo-symbols'
import { Pressable, StyleSheet, View } from 'react-native'
import { SwatchRow } from '@/brand/swatch-row'
import { Button, ButtonIcon, ButtonText } from '@/components/ui/button'
import {
  ToggleGroup,
  ToggleGroupItem,
  ToggleGroupItemIcon,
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

const ALIGNS = [
  {
    key: 'left',
    symbol: {
      ios: 'text.alignleft',
      android: 'format_align_left',
      web: 'format_align_left',
    },
  },
  {
    key: 'center',
    symbol: {
      ios: 'text.aligncenter',
      android: 'format_align_center',
      web: 'format_align_center',
    },
  },
  {
    key: 'right',
    symbol: {
      ios: 'text.alignright',
      android: 'format_align_right',
      web: 'format_align_right',
    },
  },
] as const

const STROKE_WIDTH = 0.12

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
      <SwatchRow
        value={text.color}
        onChange={(color) => restyle(text.id, { color })}
      />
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
        <ToggleGroup
          type='single'
          value={text.align}
          accessibilityLabel={strings.textStyle.align}
          onValueChange={(key) => {
            const align = ALIGNS.find((option) => option.key === key)?.key
            if (align) restyle(text.id, { align })
          }}
        >
          {ALIGNS.map((option) => (
            <ToggleGroupItem
              key={option.key}
              value={option.key}
              accessibilityLabel={strings.textStyle.aligns[option.key]}
            >
              <ToggleGroupItemIcon name={option.symbol} />
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </View>
      <View style={styles.toggles}>
        <StyleToggle
          label={strings.text.background}
          symbol={BACKGROUND}
          checked={text.background}
          onCheckedChange={(background) => restyle(text.id, { background })}
        />
        <StyleToggle
          label={strings.textStyle.stroke}
          symbol={STROKE}
          checked={text.stroke !== null}
          onCheckedChange={(on) =>
            restyle(text.id, {
              stroke: on
                ? {
                    color: text.color === '#000000' ? '#ffffff' : '#000000',
                    width: STROKE_WIDTH,
                  }
                : null,
            })
          }
        />
        <StyleToggle
          label={strings.textStyle.shadow}
          symbol={SHADOW}
          checked={text.shadow}
          onCheckedChange={(shadow) => restyle(text.id, { shadow })}
        />
      </View>
      {text.stroke ? (
        <SwatchRow
          label={strings.textStyle.stroke}
          value={text.stroke.color}
          onChange={(color) =>
            restyle(text.id, {
              stroke: { color, width: text.stroke?.width ?? STROKE_WIDTH },
            })
          }
        />
      ) : null}
    </View>
  )
}

function StyleToggle({
  label,
  symbol,
  checked,
  onCheckedChange,
}: {
  label: string
  symbol: SymbolViewProps['name']
  checked: boolean
  onCheckedChange: (checked: boolean) => void
}) {
  return (
    <Button
      variant={checked ? 'secondary' : 'ghost'}
      size='sm'
      accessibilityRole='switch'
      accessibilityState={{ checked }}
      onPress={() => {
        void Haptics.selectionAsync()
        onCheckedChange(!checked)
      }}
      style={checked ? styles.toggleOn : styles.toggleOff}
    >
      <ButtonIcon name={symbol} />
      <ButtonText>{label}</ButtonText>
    </Button>
  )
}

const BACKGROUND = {
  ios: 'rectangle.fill',
  android: 'rectangle',
  web: 'rectangle',
} as const
const STROKE = {
  ios: 'pencil.and.outline',
  android: 'border_color',
  web: 'border_color',
} as const
const SHADOW = { ios: 'shadow', android: 'shadow', web: 'shadow' } as const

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
  toggles: { flexDirection: 'row', gap: Spacing.xs, flexWrap: 'wrap' },
  toggleOn: { borderWidth: 1, borderColor: Colors.primary },
  toggleOff: { borderWidth: 1, borderColor: Colors.border },
  swatch: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  chosen: { borderWidth: 3, borderColor: Colors.primary },
})
