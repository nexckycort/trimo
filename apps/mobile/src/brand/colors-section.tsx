import {
  type BrandColor,
  moveBrandColor,
  removeBrandColor,
  renameBrandColor,
} from '@trimo/core'
import { Spacing } from '@trimo/theme'
import { memo, useState } from 'react'
import { ScrollView, Text, View } from 'react-native'
import { NameDialog } from '@/components/name-dialog'
import {
  DropdownMenu,
  DropdownMenuItem,
  DropdownMenuItemIcon,
  DropdownMenuItemText,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { strings } from '@/i18n/strings'
import { createStyles } from '@/theme/use-theme'
import { updateBrandKit, useBrandKit } from './brand-store'
import { ResourceMenuContent } from './resource-menu'
import { useGridTile } from './use-grid-tile'

export function ColorsSection() {
  const styles = useStyles()
  const colors = useBrandKit((kit) => kit.colors)
  const size = useGridTile().size
  const [renaming, setRenaming] = useState<BrandColor | null>(null)
  const [open, setOpen] = useState(false)
  const rename = (color: BrandColor) => {
    setRenaming(color)
    setOpen(true)
  }
  return (
    <ScrollView contentContainerStyle={styles.content}>
      {colors.length === 0 ? (
        <Text style={styles.empty}>{strings.brand.colorsEmpty}</Text>
      ) : (
        <View style={styles.grid}>
          {colors.map((color, index) => (
            <ColorTile
              key={color.id}
              color={color}
              size={size}
              first={index === 0}
              last={index === colors.length - 1}
              onRename={rename}
            />
          ))}
        </View>
      )}
      <NameDialog
        maxLength={40}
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
    </ScrollView>
  )
}

const ColorTile = memo(function ColorTile({
  color,
  size,
  first,
  last,
  onRename,
}: {
  color: BrandColor
  size: number
  first: boolean
  last: boolean
  onRename: (color: BrandColor) => void
}) {
  const styles = useStyles()
  const [menuOpen, setMenuOpen] = useState(false)
  const hex = color.hex.toUpperCase()
  const label = color.name || hex
  return (
    <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen}>
      <DropdownMenuTrigger
        accessibilityLabel={strings.brand.renameColor(label)}
        accessibilityHint={strings.brand.resourceOptions}
        onPress={() => onRename(color)}
        onLongPress={() => setMenuOpen(true)}
        style={[styles.tile, { width: size }]}
      >
        <View
          style={[styles.swatch, { height: size, backgroundColor: color.hex }]}
        />
        <Text style={styles.name} numberOfLines={1}>
          {label}
        </Text>
        {color.name ? <Text style={styles.hex}>{hex}</Text> : null}
      </DropdownMenuTrigger>
      <ResourceMenuContent
        title={label}
        first={first}
        last={last}
        onMove={(by) =>
          updateBrandKit((kit) => moveBrandColor(kit, color.id, by))
        }
        onRemove={() =>
          updateBrandKit((kit) => removeBrandColor(kit, color.id))
        }
      >
        <DropdownMenuItem onSelect={() => onRename(color)}>
          <DropdownMenuItemIcon name={RENAME_ICON} />
          <DropdownMenuItemText>{strings.brand.rename}</DropdownMenuItemText>
        </DropdownMenuItem>
      </ResourceMenuContent>
    </DropdownMenu>
  )
})

const RENAME_ICON = { ios: 'pencil', android: 'edit', web: 'edit' } as const

const useStyles = createStyles((theme) => ({
  content: { padding: Spacing.lg },
  empty: { color: theme.mutedForeground, fontSize: 15 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.md },
  tile: { gap: Spacing.xs },
  swatch: {
    borderRadius: 18,
    borderCurve: 'continuous',
    borderWidth: 1,
    borderColor: theme.border,
  },
  name: { color: theme.foreground, fontSize: 14, fontWeight: '500' },
  hex: { color: theme.mutedForeground, fontSize: 12 },
}))
