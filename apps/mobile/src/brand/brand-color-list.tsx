import * as Haptics from 'expo-haptics'
import { SymbolView, type SymbolViewProps } from 'expo-symbols'
import { useState } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { Colors, Spacing } from '@/constants/theme'
import { strings } from '@/i18n/strings'
import {
  type BrandColor,
  moveBrandColor,
  removeBrandColor,
  renameBrandColor,
} from './brand-kit'
import { BrandNameDialog } from './brand-name-dialog'
import { updateBrandKit, useBrandKit } from './brand-store'

export function BrandColorList() {
  const colors = useBrandKit((kit) => kit.colors)
  const [renaming, setRenaming] = useState<BrandColor | null>(null)
  const [open, setOpen] = useState(false)
  if (colors.length === 0)
    return <Text style={styles.empty}>{strings.brand.colorsEmpty}</Text>
  return (
    <View style={styles.list}>
      {colors.map((color, index) => (
        <BrandColorRow
          key={color.id}
          color={color}
          first={index === 0}
          last={index === colors.length - 1}
          onRename={() => {
            setRenaming(color)
            setOpen(true)
          }}
        />
      ))}
      <BrandNameDialog
        open={open}
        title={strings.brand.renameTitle}
        label={strings.brand.nameLabel}
        name={renaming?.name ?? ''}
        onOpenChange={setOpen}
        onSave={(name) => {
          if (renaming)
            updateBrandKit((kit) => renameBrandColor(kit, renaming.id, name))
          setOpen(false)
        }}
      />
    </View>
  )
}

function BrandColorRow({
  color,
  first,
  last,
  onRename,
}: {
  color: BrandColor
  first: boolean
  last: boolean
  onRename: () => void
}) {
  const hex = color.hex.toUpperCase()
  const label = color.name || hex
  return (
    <View style={styles.row}>
      <Pressable
        accessibilityRole='button'
        accessibilityLabel={strings.brand.renameColor(label)}
        onPress={onRename}
        style={styles.identity}
      >
        <View style={[styles.swatch, { backgroundColor: color.hex }]} />
        <View style={styles.names}>
          <Text style={styles.name} numberOfLines={1}>
            {label}
          </Text>
          {color.name ? <Text style={styles.hex}>{hex}</Text> : null}
        </View>
      </Pressable>
      <RowAction
        label={strings.brand.moveUp(label)}
        symbol={UP}
        disabled={first}
        onPress={() =>
          updateBrandKit((kit) => moveBrandColor(kit, color.id, -1))
        }
      />
      <RowAction
        label={strings.brand.moveDown(label)}
        symbol={DOWN}
        disabled={last}
        onPress={() =>
          updateBrandKit((kit) => moveBrandColor(kit, color.id, 1))
        }
      />
      <RowAction
        label={strings.brand.removeColor(label)}
        symbol={REMOVE}
        tint={Colors.destructive}
        onPress={() => updateBrandKit((kit) => removeBrandColor(kit, color.id))}
      />
    </View>
  )
}

function RowAction({
  label,
  symbol,
  disabled = false,
  tint = Colors.textSecondary,
  onPress,
}: {
  label: string
  symbol: SymbolViewProps['name']
  disabled?: boolean
  tint?: string
  onPress: () => void
}) {
  return (
    <Pressable
      accessibilityRole='button'
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      hitSlop={4}
      onPress={() => {
        void Haptics.selectionAsync()
        onPress()
      }}
      style={[styles.action, disabled ? styles.disabled : null]}
    >
      <SymbolView name={symbol} size={18} tintColor={tint} />
    </Pressable>
  )
}

const UP = {
  ios: 'chevron.up',
  android: 'keyboard_arrow_up',
  web: 'keyboard_arrow_up',
} as const
const DOWN = {
  ios: 'chevron.down',
  android: 'keyboard_arrow_down',
  web: 'keyboard_arrow_down',
} as const
const REMOVE = { ios: 'trash', android: 'delete', web: 'delete' } as const

const styles = StyleSheet.create({
  empty: { color: Colors.textSecondary, fontSize: 14 },
  list: {
    borderRadius: 12,
    borderCurve: 'continuous',
    overflow: 'hidden',
    backgroundColor: Colors.surface,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingRight: Spacing.xs,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Colors.border,
  },
  identity: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    minHeight: 56,
    paddingHorizontal: Spacing.lg,
  },
  swatch: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  names: { flex: 1 },
  name: { color: Colors.text, fontSize: 16 },
  hex: { color: Colors.textSecondary, fontSize: 12 },
  action: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  disabled: { opacity: 0.3 },
})
