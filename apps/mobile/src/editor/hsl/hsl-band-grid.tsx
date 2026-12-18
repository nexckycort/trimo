import {
  gradeHsl,
  HSL_BANDS,
  type HslBand,
  hslBandChanged,
  type HslRecipe,
  hslToRgb,
} from '@trimo/core'
import { Spacing } from '@trimo/theme'
import * as Haptics from 'expo-haptics'
import { memo, useMemo } from 'react'
import { Pressable, Text, View } from 'react-native'
import { font, radius } from '@/components/ui/tokens'
import { strings } from '@/i18n/strings'
import { createStyles } from '@/theme/use-theme'

const rgb = (channels: readonly number[]) =>
  `rgb(${channels.map((value) => Math.round(value * 255)).join(', ')})`

const ORIGINALS = HSL_BANDS.map(({ angle }) => hslToRgb(angle, 0.8, 0.53))

export function HslBandGrid({
  recipe,
  band,
  onSelect,
}: {
  recipe: HslRecipe
  band: HslBand
  onSelect: (band: HslBand) => void
}) {
  const styles = useStyles()
  const tiles = useMemo(
    () =>
      HSL_BANDS.map(({ id }, index) => {
        const [r = 0, g = 0, b = 0] = ORIGINALS[index] ?? []
        return {
          id,
          original: rgb([r, g, b]),
          graded: rgb(gradeHsl(recipe, r, g, b)),
          changed: hslBandChanged(recipe[id]),
        }
      }),
    [recipe]
  )
  return (
    <View
      accessibilityRole='radiogroup'
      accessibilityLabel={strings.hsl.band}
      style={styles.grid}
    >
      {tiles.map((tile) => (
        <BandTile
          key={tile.id}
          id={tile.id}
          original={tile.original}
          graded={tile.graded}
          changed={tile.changed}
          selected={tile.id === band}
          onSelect={onSelect}
        />
      ))}
    </View>
  )
}

const BandTile = memo(function BandTile({
  id,
  original,
  graded,
  changed,
  selected,
  onSelect,
}: {
  id: HslBand
  original: string
  graded: string
  changed: boolean
  selected: boolean
  onSelect: (band: HslBand) => void
}) {
  const styles = useStyles()
  const label = strings.hsl.bands[id]
  return (
    <Pressable
      accessibilityRole='radio'
      accessibilityLabel={label}
      accessibilityState={{ checked: selected }}
      testID={`hsl-band-${id}`}
      onPress={() => {
        if (selected) return
        void Haptics.selectionAsync()
        onSelect(id)
      }}
      style={styles.tile}
    >
      <View style={[styles.swatch, selected && styles.selected]}>
        <View style={[styles.half, { backgroundColor: original }]} />
        <View style={[styles.half, { backgroundColor: graded }]} />
        {changed ? <View style={styles.changed} /> : null}
      </View>
      <Text
        style={[styles.label, selected && styles.selectedLabel]}
        numberOfLines={1}
        maxFontSizeMultiplier={1.3}
      >
        {label}
      </Text>
    </Pressable>
  )
})

const useStyles = createStyles((colors) => ({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm },
  tile: {
    flexBasis: '22%',
    flexGrow: 1,
    alignItems: 'center',
    gap: Spacing.xs,
  },
  swatch: {
    flexDirection: 'row',
    alignSelf: 'stretch',
    height: 44,
    borderRadius: radius.sm,
    borderCurve: 'continuous',
    borderWidth: 2,
    borderColor: 'transparent',
    overflow: 'hidden',
  },
  selected: { borderColor: colors.primary },
  half: { flex: 1 },
  changed: {
    position: 'absolute',
    top: 4,
    right: 4,
    width: 8,
    height: 8,
    borderRadius: radius.full,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.foreground,
  },
  label: { ...font.label, color: colors.mutedForeground },
  selectedLabel: { color: colors.foreground },
}))
