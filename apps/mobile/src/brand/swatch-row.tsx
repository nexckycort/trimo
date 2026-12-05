import * as Haptics from 'expo-haptics'
import { SymbolView } from 'expo-symbols'
import { useState } from 'react'
import { FlatList, Pressable, Text, View } from 'react-native'
import { Spacing } from '@/constants/theme'
import { strings } from '@/i18n/strings'
import { createStyles, useColors } from '@/theme/use-theme'
import { hasBrandColor, MAX_BRAND_COLORS } from './brand-kit'
import { saveBrandColor, useBrandKit, useBrandLibrary } from './brand-store'
import { CustomColorDialog } from './custom-color-dialog'

export function SwatchRow({
  label,
  value,
  onChange,
}: {
  label?: string
  value: string | null
  onChange: (hex: string) => void
}) {
  const styles = useStyles()
  const colors = useBrandKit((kit) => kit.colors)
  const recent = useBrandLibrary((library) => library.recent)
  const [picking, setPicking] = useState(false)
  const current = value?.toLowerCase() ?? null
  const swatches = [
    ...colors.map((color) => ({
      key: color.id,
      hex: color.hex,
      fill: { backgroundColor: color.hex },
      label: strings.brand.brandColor(color.name || color.hex.toUpperCase()),
    })),
    ...recent
      .filter((hex) => !hasBrandColor(colors, hex))
      .map((hex) => ({
        key: hex,
        hex,
        fill: { backgroundColor: hex },
        label: strings.brand.recentColor(hex.toUpperCase()),
      })),
  ]
  const unsaved =
    current !== null &&
    colors.length < MAX_BRAND_COLORS &&
    !hasBrandColor(colors, current)
      ? current
      : null
  return (
    <View style={styles.row}>
      {label ? <Text style={styles.label}>{label}</Text> : null}
      <FlatList
        horizontal
        data={swatches}
        extraData={current}
        keyExtractor={swatchKey}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.swatches}
        renderItem={({ item }) => (
          <Pressable
            accessibilityRole='radio'
            accessibilityLabel={item.label}
            accessibilityState={{ checked: current === item.hex }}
            hitSlop={6}
            onPress={() => {
              void Haptics.selectionAsync()
              onChange(item.hex)
            }}
            style={[
              styles.swatch,
              item.fill,
              current === item.hex ? styles.chosen : null,
            ]}
          />
        )}
        ListFooterComponent={
          <View style={styles.actions}>
            <RowButton
              label={strings.brand.custom}
              symbol={CUSTOM}
              onPress={() => setPicking(true)}
            />
            {unsaved ? (
              <RowButton
                label={strings.brand.addCurrent}
                symbol={SAVE}
                onPress={() => saveBrandColor(unsaved)}
              />
            ) : null}
          </View>
        }
      />
      <CustomColorDialog
        open={picking}
        initial={current ?? '#ffffff'}
        onOpenChange={setPicking}
        onApply={onChange}
      />
    </View>
  )
}

function RowButton({
  label,
  symbol,
  onPress,
}: {
  label: string
  symbol: typeof CUSTOM | typeof SAVE
  onPress: () => void
}) {
  const theme = useColors()
  const styles = useStyles()
  return (
    <Pressable
      accessibilityRole='button'
      accessibilityLabel={label}
      hitSlop={6}
      onPress={() => {
        void Haptics.selectionAsync()
        onPress()
      }}
      style={styles.button}
    >
      <SymbolView name={symbol} size={16} tintColor={theme.mutedForeground} />
    </Pressable>
  )
}

const swatchKey = (swatch: { key: string }) => swatch.key

const CUSTOM = {
  ios: 'eyedropper.halffull',
  android: 'colorize',
  web: 'colorize',
} as const
const SAVE = {
  ios: 'bookmark',
  android: 'bookmark_add',
  web: 'bookmark_add',
} as const

const useStyles = createStyles((theme) => ({
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  label: { color: theme.mutedForeground, fontSize: 13 },
  swatches: { alignItems: 'center', gap: Spacing.md, minHeight: 44 },
  swatch: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: theme.border,
  },
  chosen: { borderWidth: 3, borderColor: theme.primary },
  actions: { flexDirection: 'row', gap: Spacing.md },
  button: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: theme.mutedForeground,
    alignItems: 'center',
    justifyContent: 'center',
  },
}))
