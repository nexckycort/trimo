import { moveBrandFont, toggleBrandFont } from '@trimo/core'
import { Spacing } from '@trimo/theme'
import * as Haptics from 'expo-haptics'
import { SymbolView } from 'expo-symbols'
import { memo, useState } from 'react'
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import {
  DropdownMenu,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { FontText } from '@/editor/text/font-text'
import { TEXT_FONTS, useMyTextFonts } from '@/editor/text/fonts'
import { strings } from '@/i18n/strings'
import { createStyles, useColors } from '@/theme/use-theme'
import { updateBrandKit, useBrandKit } from './brand-store'
import { ResourceMenuContent } from './resource-menu'
import { useGridTile } from './use-grid-tile'

export function FontsSection() {
  const styles = useStyles()
  const fonts = useBrandKit((kit) => kit.fonts)
  const size = useGridTile().size
  const all = [...useMyTextFonts(), ...TEXT_FONTS]
  const chosen = fonts.flatMap((id) => all.filter((font) => font.id === id))
  const picked = new Set(fonts)
  const others = all.filter((font) => !picked.has(font.id))
  return (
    <ScrollView contentContainerStyle={styles.content}>
      {chosen.length === 0 ? (
        <Text style={styles.empty}>{strings.brand.fontsEmpty}</Text>
      ) : (
        <View style={styles.grid}>
          {chosen.map((font, index) => (
            <FontTile
              key={font.id}
              id={font.id}
              label={font.label}
              size={size}
              first={index === 0}
              last={index === chosen.length - 1}
            />
          ))}
        </View>
      )}
      {others.length === 0 ? null : (
        <View style={styles.more}>
          <Text style={styles.moreTitle} accessibilityRole='header'>
            {strings.brand.moreFonts}
          </Text>
          <View style={styles.list}>
            {others.map((font) => (
              <AddFontRow key={font.id} id={font.id} label={font.label} />
            ))}
          </View>
        </View>
      )}
    </ScrollView>
  )
}

const FontTile = memo(function FontTile({
  id,
  label,
  size,
  first,
  last,
}: {
  id: string
  label: string
  size: number
  first: boolean
  last: boolean
}) {
  const styles = useStyles()
  const [menuOpen, setMenuOpen] = useState(false)
  return (
    <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen}>
      <DropdownMenuTrigger
        accessibilityLabel={label}
        accessibilityHint={strings.brand.resourceOptions}
        onLongPress={() => setMenuOpen(true)}
        style={[styles.tile, { width: size, height: size }]}
      >
        <FontText font={id} style={styles.sample} allowFontScaling={false}>
          Aa
        </FontText>
        <Text style={styles.label} numberOfLines={1}>
          {label}
        </Text>
      </DropdownMenuTrigger>
      <ResourceMenuContent
        title={label}
        first={first}
        last={last}
        onMove={(by) => updateBrandKit((kit) => moveBrandFont(kit, id, by))}
        onRemove={() => updateBrandKit((kit) => toggleBrandFont(kit, id))}
      />
    </DropdownMenu>
  )
})

function AddFontRow({ id, label }: { id: string; label: string }) {
  const theme = useColors()
  const styles = useStyles()
  return (
    <Pressable
      accessibilityRole='button'
      accessibilityLabel={strings.brand.addFont(label)}
      android_ripple={{ color: theme.border }}
      onPress={() => {
        void Haptics.selectionAsync()
        updateBrandKit((kit) => toggleBrandFont(kit, id))
      }}
      style={styles.row}
    >
      <FontText font={id} style={styles.rowSample} allowFontScaling={false}>
        Aa
      </FontText>
      <Text style={styles.rowLabel}>{label}</Text>
      <SymbolView name={ADD_ICON} size={18} tintColor={theme.tint} />
    </Pressable>
  )
}

const ADD_ICON = {
  ios: 'plus.circle',
  android: 'add_circle',
  web: 'add_circle',
} as const

const useStyles = createStyles((theme) => ({
  content: { gap: Spacing.xl, padding: Spacing.lg },
  empty: { color: theme.mutedForeground, fontSize: 15 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.md },
  tile: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.xs,
    padding: Spacing.sm,
    borderRadius: 18,
    borderCurve: 'continuous',
    backgroundColor: theme.card,
  },
  sample: { color: theme.foreground, fontSize: 34 },
  label: { color: theme.mutedForeground, fontSize: 12 },
  more: { gap: Spacing.md },
  moreTitle: { color: theme.foreground, fontSize: 17, fontWeight: '600' },
  list: {
    borderRadius: 14,
    borderCurve: 'continuous',
    overflow: 'hidden',
    backgroundColor: theme.card,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    minHeight: 52,
    paddingHorizontal: Spacing.lg,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: theme.border,
  },
  rowSample: { width: 40, color: theme.foreground, fontSize: 20 },
  rowLabel: { flex: 1, color: theme.foreground, fontSize: 16 },
}))
