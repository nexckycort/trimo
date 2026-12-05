import * as Haptics from 'expo-haptics'
import { SymbolView } from 'expo-symbols'
import { memo, useState } from 'react'
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import {
  DropdownMenu,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Colors, Spacing } from '@/constants/theme'
import { fontFace, TEXT_FONTS } from '@/editor/text/fonts'
import { strings } from '@/i18n/strings'
import { moveBrandFont, toggleBrandFont } from './brand-kit'
import { updateBrandKit, useBrandKit } from './brand-store'
import { ResourceMenuContent } from './resource-menu'
import { useGridTile } from './use-grid-tile'

export function FontsSection() {
  const fonts = useBrandKit((kit) => kit.fonts)
  const size = useGridTile()
  const chosen = fonts.flatMap((id) =>
    TEXT_FONTS.filter((font) => font.id === id)
  )
  const others = TEXT_FONTS.filter((font) => !fonts.includes(font.id))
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
  const [menuOpen, setMenuOpen] = useState(false)
  return (
    <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen}>
      <DropdownMenuTrigger
        accessibilityLabel={label}
        accessibilityHint={strings.brand.resourceOptions}
        onLongPress={() => setMenuOpen(true)}
        style={[styles.tile, { width: size, height: size }]}
      >
        <Text style={[styles.sample, fontFace(id)]} allowFontScaling={false}>
          Aa
        </Text>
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
  return (
    <Pressable
      accessibilityRole='button'
      accessibilityLabel={strings.brand.addFont(label)}
      android_ripple={RIPPLE}
      onPress={() => {
        void Haptics.selectionAsync()
        updateBrandKit((kit) => toggleBrandFont(kit, id))
      }}
      style={styles.row}
    >
      <Text style={[styles.rowSample, fontFace(id)]} allowFontScaling={false}>
        Aa
      </Text>
      <Text style={styles.rowLabel}>{label}</Text>
      <SymbolView name={ADD_ICON} size={18} tintColor={Colors.primary} />
    </Pressable>
  )
}

const ADD_ICON = {
  ios: 'plus.circle',
  android: 'add_circle',
  web: 'add_circle',
} as const

const RIPPLE = { color: Colors.border }

const styles = StyleSheet.create({
  content: { gap: Spacing.xl, padding: Spacing.lg },
  empty: { color: Colors.textSecondary, fontSize: 15 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.md },
  tile: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.xs,
    padding: Spacing.sm,
    borderRadius: 18,
    borderCurve: 'continuous',
    backgroundColor: Colors.surface,
  },
  sample: { color: Colors.text, fontSize: 34 },
  label: { color: Colors.textSecondary, fontSize: 12 },
  more: { gap: Spacing.md },
  moreTitle: { color: Colors.text, fontSize: 17, fontWeight: '600' },
  list: {
    borderRadius: 14,
    borderCurve: 'continuous',
    overflow: 'hidden',
    backgroundColor: Colors.surface,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    minHeight: 52,
    paddingHorizontal: Spacing.lg,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Colors.border,
  },
  rowSample: { width: 40, color: Colors.text, fontSize: 20 },
  rowLabel: { flex: 1, color: Colors.text, fontSize: 16 },
})
