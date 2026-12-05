import * as Haptics from 'expo-haptics'
import { SymbolView } from 'expo-symbols'
import { memo, useState } from 'react'
import { Image, Pressable, Text, View } from 'react-native'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuItemIcon,
  DropdownMenuItemText,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Spacing } from '@/constants/theme'
import { strings } from '@/i18n/strings'
import { createStyles, useColors } from '@/theme/use-theme'
import { type BrandKit, mediaIn, resourceCount } from './brand-kit'
import { BRAND_GRADIENT } from './brand-sections'
import { brandMediaUri } from './brand-store'

export const KitCard = memo(function KitCard({
  kit,
  active,
  deletable,
  onActivate,
  onRename,
  onDuplicate,
  onDelete,
}: {
  kit: BrandKit
  active: boolean
  deletable: boolean
  onActivate: (id: string) => void
  onRename: (kit: BrandKit) => void
  onDuplicate: (kit: BrandKit) => void
  onDelete: (kit: BrandKit) => void
}) {
  const styles = useStyles()
  const theme = useColors()
  const [menuOpen, setMenuOpen] = useState(false)
  const logo = mediaIn(kit, 'logos').at(0)
  return (
    <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen}>
      <View style={[styles.frame, active ? styles.frameActive : null]}>
        <Pressable
          accessibilityRole='button'
          accessibilityLabel={kit.name}
          accessibilityHint={strings.brand.activateKitHint}
          accessibilityState={{ selected: active }}
          onPress={() => {
            void Haptics.selectionAsync()
            onActivate(kit.id)
          }}
          onLongPress={() => {
            void Haptics.selectionAsync()
            setMenuOpen(true)
          }}
          style={({ pressed }) => [
            styles.card,
            pressed ? styles.pressed : null,
          ]}
        >
          <View style={styles.top}>
            <View style={[styles.icon, active ? styles.iconActive : null]}>
              {logo ? (
                <Image
                  source={{ uri: brandMediaUri(logo) }}
                  resizeMode='contain'
                  resizeMethod='resize'
                  style={styles.logo}
                />
              ) : (
                <SymbolView
                  name={KIT_ICON}
                  size={22}
                  tintColor={
                    active ? theme.primaryForeground : theme.mutedForeground
                  }
                />
              )}
            </View>
            <DropdownMenuTrigger
              accessibilityLabel={strings.brand.kitOptions(kit.name)}
              hitSlop={Spacing.sm}
            >
              <SymbolView
                name={MORE_ICON}
                size={18}
                tintColor={theme.foreground}
              />
            </DropdownMenuTrigger>
          </View>
          <Text numberOfLines={2} style={styles.name}>
            {kit.name}
          </Text>
          <Text numberOfLines={1} style={styles.meta}>
            {strings.brand.resources(resourceCount(kit))}
          </Text>
        </Pressable>
      </View>
      <DropdownMenuContent align='end'>
        <DropdownMenuLabel>{kit.name}</DropdownMenuLabel>
        <DropdownMenuItem onSelect={() => onRename(kit)}>
          <DropdownMenuItemIcon name={RENAME_ICON} />
          <DropdownMenuItemText>{strings.brand.rename}</DropdownMenuItemText>
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => onDuplicate(kit)}>
          <DropdownMenuItemIcon name={DUPLICATE_ICON} />
          <DropdownMenuItemText>{strings.brand.duplicate}</DropdownMenuItemText>
        </DropdownMenuItem>
        {deletable ? (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              variant='destructive'
              onSelect={() => onDelete(kit)}
            >
              <DropdownMenuItemIcon name={DELETE_ICON} />
              <DropdownMenuItemText>
                {strings.common.delete}
              </DropdownMenuItemText>
            </DropdownMenuItem>
          </>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  )
})

export function NewKitCard({ onPress }: { onPress: () => void }) {
  const theme = useColors()
  const styles = useStyles()
  return (
    <Pressable
      accessibilityRole='button'
      accessibilityLabel={strings.brand.newKit}
      onPress={onPress}
      style={({ pressed }) => [styles.newKit, pressed ? styles.pressed : null]}
    >
      <SymbolView name={ADD_ICON} size={26} tintColor={theme.foreground} />
      <Text style={styles.newKitText}>{strings.brand.newKit}</Text>
    </Pressable>
  )
}

const KIT_ICON = {
  ios: 'sparkles',
  android: 'auto_awesome',
  web: 'auto_awesome',
} as const
const MORE_ICON = {
  ios: 'ellipsis',
  android: 'more_horiz',
  web: 'more_horiz',
} as const
const ADD_ICON = { ios: 'plus', android: 'add', web: 'add' } as const
const RENAME_ICON = { ios: 'pencil', android: 'edit', web: 'edit' } as const
const DUPLICATE_ICON = {
  ios: 'plus.square.on.square',
  android: 'content_copy',
  web: 'content_copy',
} as const
const DELETE_ICON = { ios: 'trash', android: 'delete', web: 'delete' } as const

const CARD_HEIGHT = 118

const useStyles = createStyles((theme) => ({
  frame: {
    padding: 1.5,
    borderRadius: 20,
    borderCurve: 'continuous',
    backgroundColor: theme.border,
  },
  frameActive: { padding: 2, backgroundImage: BRAND_GRADIENT },
  card: {
    width: 172,
    height: CARD_HEIGHT,
    gap: Spacing.xs,
    padding: Spacing.md,
    borderRadius: 18,
    borderCurve: 'continuous',
    backgroundColor: theme.card,
  },
  pressed: { opacity: 0.7 },
  top: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
  },
  icon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    backgroundColor: theme.muted,
  },
  iconActive: { backgroundColor: theme.primary },
  logo: { width: '100%', height: '100%' },
  name: { color: theme.foreground, fontSize: 15, fontWeight: '600' },
  meta: { color: theme.mutedForeground, fontSize: 13 },
  newKit: {
    width: 112,
    height: CARD_HEIGHT + 3,
    gap: Spacing.sm,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 20,
    borderCurve: 'continuous',
    borderWidth: 1.5,
    borderColor: theme.border,
    backgroundColor: theme.card,
  },
  newKitText: { color: theme.foreground, fontSize: 14, fontWeight: '500' },
}))
