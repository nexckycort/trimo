import {
  DEFAULT_TEXT_BOX,
  isDecoration,
  resizeLinkedTexts,
  steadyTextSize,
  styleLinkedTexts,
  type TextOverlay,
  type TextStyle,
} from '@trimo/core'
import { Spacing } from '@trimo/theme'
import * as Haptics from 'expo-haptics'
import type { SymbolViewProps } from 'expo-symbols'
import { Pressable, View } from 'react-native'
import { SwatchRow } from '@/brand/swatch-row'
import { Button, ButtonIcon, ButtonText } from '@/components/ui/button'
import {
  ToggleGroup,
  ToggleGroupItem,
  ToggleGroupItemIcon,
  ToggleGroupItemText,
} from '@/components/ui/toggle-group'
import { strings } from '@/i18n/strings'
import { createStyles } from '@/theme/use-theme'
import { rememberCaptionPlacement } from '../captions/captions-store'
import { useSelectedText, useTool } from '../tools/tool-context'
import { swatches, TEXT_COLORS } from './text-colors'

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
  return (text: TextOverlay, style: TextStyle) => {
    const timeUs = playheadUs.get()
    edit((current) =>
      style.size === undefined
        ? styleLinkedTexts(current, text.id, style)
        : resizeLinkedTexts(current, text.id, timeUs, style.size)
    )
    if (style.size !== undefined) rememberCaptionPlacement(text)
  }
}

export function TextStylePanel() {
  const text = useSelectedText()
  if (!text) return null
  return <TextStyleControls text={text} />
}

export function TextStyleControls({ text }: { text: TextOverlay }) {
  const styles = useStyles()
  const restyle = useRestyleText()
  const shown = steadyTextSize(text)
  const size = SIZES.find((candidate) => candidate.value === shown)
  const hasWords = !isDecoration(text)
  return (
    <View style={styles.panel}>
      <SwatchRow
        value={text.color}
        onChange={(color) => restyle(text, { color })}
      />
      <View style={styles.row}>
        {TEXT_COLORS.map((color) => (
          <Pressable
            key={color.key}
            accessibilityRole='radio'
            accessibilityLabel={strings.text.colors[color.key]}
            accessibilityState={{ checked: text.color === color.hex }}
            hitSlop={8}
            onPress={() => {
              void Haptics.selectionAsync()
              restyle(text, { color: color.hex })
            }}
            style={[
              styles.swatch,
              swatches[color.key],
              text.color === color.hex ? styles.chosen : null,
            ]}
          />
        ))}
      </View>
      {hasWords ? (
        <View style={styles.row}>
          <ToggleGroup
            type='single'
            value={size?.key ?? ''}
            accessibilityLabel={strings.text.size}
            onValueChange={(key) => {
              const next = SIZES.find((candidate) => candidate.key === key)
              if (next) restyle(text, { size: next.value })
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
              if (align) restyle(text, { align })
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
      ) : null}
      <View style={styles.toggles}>
        {hasWords ? (
          <StyleToggle
            label={strings.text.background}
            symbol={BACKGROUND}
            checked={text.background}
            onCheckedChange={(background) =>
              restyle(text, { background, box: null })
            }
          />
        ) : null}
        {text.background ? (
          <StyleToggle
            label={strings.text.boxLines}
            symbol={LINES}
            checked={text.box?.lines ?? false}
            onCheckedChange={(lines) =>
              restyle(text, {
                box: { ...(text.box ?? DEFAULT_TEXT_BOX), lines },
              })
            }
          />
        ) : null}
        <StyleToggle
          label={strings.textStyle.stroke}
          symbol={STROKE}
          checked={text.stroke !== null}
          onCheckedChange={(on) =>
            restyle(text, {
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
          onCheckedChange={(shadow) => restyle(text, { shadow })}
        />
      </View>
      {text.background ? (
        <SwatchRow
          label={strings.text.boxColor}
          value={text.box?.color ?? null}
          onChange={(color) =>
            restyle(text, {
              box: { ...(text.box ?? DEFAULT_TEXT_BOX), color },
            })
          }
        />
      ) : null}
      {text.stroke ? (
        <SwatchRow
          label={strings.textStyle.stroke}
          value={text.stroke.color}
          onChange={(color) =>
            restyle(text, {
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
  const styles = useStyles()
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
const LINES = {
  ios: 'rectangle.grid.1x2.fill',
  android: 'view_agenda',
  web: 'view_agenda',
} as const
const STROKE = {
  ios: 'pencil.and.outline',
  android: 'border_color',
  web: 'border_color',
} as const
const SHADOW = { ios: 'shadow', android: 'shadow', web: 'shadow' } as const

const useStyles = createStyles((colors) => ({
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
  toggleOn: { borderWidth: 1, borderColor: colors.tint },
  toggleOff: { borderWidth: 1, borderColor: colors.border },
  swatch: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: colors.border,
  },
  chosen: { borderWidth: 3, borderColor: colors.tint },
}))
