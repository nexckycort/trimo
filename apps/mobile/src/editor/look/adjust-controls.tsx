import {
  ADJUSTMENT_KEYS,
  type AdjustmentKey,
  adjustmentRange,
  type Adjustments,
  isNeutral,
  type LookTarget,
  resetAdjustments,
  setAdjustment,
  setAdjustments,
} from '@trimo/core'
import { Spacing } from '@trimo/theme'
import * as Haptics from 'expo-haptics'
import { SymbolView } from 'expo-symbols'
import { memo, type ReactNode, useState } from 'react'
import { FlatList, Pressable, Text, View } from 'react-native'
import { Button, ButtonIcon } from '@/components/ui/button'
import { toast } from '@/components/ui/toast-store'
import { strings } from '@/i18n/strings'
import { createStyles, useColors } from '@/theme/use-theme'
import { useTool } from '../tools/tool-context'
import { useAdjustClipboard } from './adjust-clipboard'
import { LookSlider } from './look-slider'

export function AdjustControls({
  target,
  adjust,
  children,
}: {
  target: LookTarget
  adjust: Adjustments
  children?: ReactNode
}) {
  const styles = useStyles()
  const { edit } = useTool()
  const [selected, setSelected] = useState<AdjustmentKey>('brightness')
  const copied = useAdjustClipboard((state) => state.copied)
  const choose = (key: AdjustmentKey) => {
    void Haptics.selectionAsync()
    setSelected(key)
  }
  return (
    <View style={styles.controls}>
      <FlatList
        horizontal
        data={ADJUSTMENT_KEYS}
        extraData={[selected, adjust]}
        keyExtractor={adjustmentKey}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.keys}
        renderItem={({ item }) => (
          <AdjustButton
            adjustment={item}
            selected={item === selected}
            changed={adjust[item] !== 0}
            onChoose={choose}
          />
        )}
      />
      <View style={styles.slider}>
        <LookSlider
          key={selected}
          label={strings.look.adjustments[selected]}
          value={adjust[selected]}
          range={adjustmentRange(selected)}
          onCommit={(value) =>
            edit((project) => setAdjustment(project, target, selected, value))
          }
        />
      </View>
      <View style={styles.actions}>
        <Button
          variant='outline'
          size='sm'
          accessibilityLabel={strings.look.reset}
          disabled={isNeutral(adjust)}
          onPress={() => edit((project) => resetAdjustments(project, target))}
        >
          <ButtonIcon name={RESET} />
        </Button>
        <Button
          variant='outline'
          size='sm'
          accessibilityLabel={strings.look.copyAdjustments}
          testID='adjust-copy'
          onPress={() => {
            useAdjustClipboard.setState({ copied: adjust })
            toast(strings.look.adjustmentsCopied)
          }}
        >
          <ButtonIcon name={COPY} />
        </Button>
        <Button
          variant='outline'
          size='sm'
          accessibilityLabel={strings.look.pasteAdjustments}
          testID='adjust-paste'
          disabled={!copied}
          onPress={() => {
            if (copied)
              edit((project) => setAdjustments(project, target, copied))
          }}
        >
          <ButtonIcon name={PASTE} />
        </Button>
        <View style={styles.end}>{children}</View>
      </View>
    </View>
  )
}

const AdjustButton = memo(function AdjustButton({
  adjustment,
  selected,
  changed,
  onChoose,
}: {
  adjustment: AdjustmentKey
  selected: boolean
  changed: boolean
  onChoose: (key: AdjustmentKey) => void
}) {
  const styles = useStyles()
  const colors = useColors()
  const label = strings.look.adjustments[adjustment]
  return (
    <Pressable
      accessibilityRole='button'
      accessibilityLabel={label}
      accessibilityState={{ selected }}
      testID={`adjust-${adjustment}`}
      onPress={() => onChoose(adjustment)}
      style={styles.key}
    >
      <View style={[styles.circle, selected && styles.selectedCircle]}>
        <SymbolView
          name={SYMBOLS[adjustment]}
          size={22}
          tintColor={selected ? colors.primaryForeground : colors.foreground}
        />
      </View>
      <Text
        style={[styles.label, selected && styles.selectedLabel]}
        numberOfLines={1}
        maxFontSizeMultiplier={1.3}
      >
        {label}
      </Text>
      {changed ? <View style={styles.changed} /> : null}
    </Pressable>
  )
})

const adjustmentKey = (key: string) => key

const RESET = {
  ios: 'arrow.counterclockwise',
  android: 'restart_alt',
  web: 'restart_alt',
} as const

const COPY = {
  ios: 'doc.on.doc',
  android: 'content_copy',
  web: 'content_copy',
} as const

const PASTE = {
  ios: 'doc.on.clipboard',
  android: 'content_paste',
  web: 'content_paste',
} as const

const SYMBOLS = {
  brightness: { ios: 'sun.max', android: 'brightness_6', web: 'brightness_6' },
  contrast: {
    ios: 'circle.lefthalf.filled',
    android: 'contrast',
    web: 'contrast',
  },
  saturation: { ios: 'drop', android: 'water_drop', web: 'water_drop' },
  exposure: { ios: 'plusminus.circle', android: 'exposure', web: 'exposure' },
  highlights: { ios: 'sun.max.fill', android: 'light_mode', web: 'light_mode' },
  shadows: { ios: 'moon', android: 'dark_mode', web: 'dark_mode' },
  temperature: {
    ios: 'thermometer.medium',
    android: 'thermostat',
    web: 'thermostat',
  },
  tint: { ios: 'paintpalette', android: 'palette', web: 'palette' },
  sharpen: { ios: 'triangle', android: 'details', web: 'details' },
  fade: { ios: 'cloud.fog', android: 'foggy', web: 'foggy' },
  vignette: { ios: 'circle.dashed', android: 'vignette', web: 'vignette' },
} as const satisfies Record<AdjustmentKey, unknown>

const CIRCLE = 48

const useStyles = createStyles((colors) => ({
  controls: { gap: Spacing.sm, paddingBottom: Spacing.md },
  keys: { gap: Spacing.xs, paddingHorizontal: Spacing.sm },
  key: { width: 64, alignItems: 'center', gap: Spacing.xs },
  circle: {
    width: CIRCLE,
    height: CIRCLE,
    borderRadius: CIRCLE / 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.muted,
  },
  selectedCircle: { backgroundColor: colors.primary },
  label: { color: colors.mutedForeground, fontSize: 11, fontWeight: '600' },
  selectedLabel: { color: colors.foreground },
  changed: {
    position: 'absolute',
    top: 2,
    right: 8,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.primary,
  },
  slider: { paddingHorizontal: Spacing.lg },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.lg,
  },
  end: { flex: 1, flexDirection: 'row', justifyContent: 'flex-end' },
}))
