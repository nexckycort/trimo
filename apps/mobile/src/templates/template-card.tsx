import { formatTimecode } from '@trimo/core'
import { media, Spacing } from '@trimo/theme'
import * as Haptics from 'expo-haptics'
import { SymbolView } from 'expo-symbols'
import { memo, useState } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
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
import { strings } from '@/i18n/strings'
import { Cover, CoverPlaceholder } from '@/projects/project-card'
import { createStyles } from '@/theme/use-theme'
import type { TemplateRow } from './template-row'

export const TemplateCard = memo(function TemplateCard({
  template,
  width,
  onUse,
  onRename,
  onDelete,
}: {
  template: TemplateRow
  width: number
  onUse: (template: TemplateRow) => void
  onRename: (id: string, name: string) => void
  onDelete: (id: string) => void
}) {
  const styles = useStyles()
  const [menuOpen, setMenuOpen] = useState(false)
  const name = template.name
  return (
    <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen}>
      <Pressable
        accessibilityRole='button'
        accessibilityLabel={name}
        accessibilityHint={strings.templates.openHint}
        onPress={() => onUse(template)}
        onLongPress={() => {
          void Haptics.selectionAsync()
          setMenuOpen(true)
        }}
        style={({ pressed }) => [
          styles.card,
          { width },
          pressed ? styles.pressed : null,
        ]}
      >
        <View style={styles.cover}>
          {template.coverUri ? (
            <Cover uri={template.coverUri} timeUs={template.coverTimeUs} />
          ) : (
            <CoverPlaceholder />
          )}
          <View style={styles.badge}>
            <Text style={styles.badgeText}>
              {formatTimecode(template.durationUs)}
            </Text>
          </View>
          <DropdownMenuTrigger
            accessibilityLabel={strings.projects.moreOptions(name)}
            hitSlop={Spacing.sm}
            style={styles.more}
          >
            <SymbolView
              name={{
                ios: 'ellipsis',
                android: 'more_horiz',
                web: 'more_horiz',
              }}
              size={16}
              weight='bold'
              tintColor={media.foreground}
            />
          </DropdownMenuTrigger>
        </View>
        <Text numberOfLines={1} style={styles.title}>
          {name}
        </Text>
        <Text numberOfLines={1} style={styles.meta}>
          {strings.templates.slotCount(template.clipCount)}
        </Text>
      </Pressable>
      <DropdownMenuContent align='start'>
        <DropdownMenuLabel>{name}</DropdownMenuLabel>
        <DropdownMenuItem onSelect={() => onRename(template.id, name)}>
          <DropdownMenuItemIcon name={RENAME_ICON} />
          <DropdownMenuItemText>{strings.projects.rename}</DropdownMenuItemText>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          variant='destructive'
          onSelect={() => onDelete(template.id)}
        >
          <DropdownMenuItemIcon name={DELETE_ICON} />
          <DropdownMenuItemText>{strings.common.delete}</DropdownMenuItemText>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
})

const RENAME_ICON = { ios: 'pencil', android: 'edit', web: 'edit' } as const
const DELETE_ICON = { ios: 'trash', android: 'delete', web: 'delete' } as const

const useStyles = createStyles((colors) => ({
  card: { gap: Spacing.xs },
  pressed: { opacity: 0.7 },
  cover: {
    aspectRatio: 0.75,
    borderRadius: 16,
    borderCurve: 'continuous',
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    backgroundColor: colors.muted,
  },
  badge: {
    position: 'absolute',
    left: Spacing.xs,
    bottom: Spacing.xs,
    paddingHorizontal: Spacing.xs,
    paddingVertical: 2,
    borderRadius: 8,
    borderCurve: 'continuous',
    backgroundColor: media.scrim,
  },
  badgeText: {
    color: media.foreground,
    fontSize: 12,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  more: {
    position: 'absolute',
    top: Spacing.xs,
    right: Spacing.xs,
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: media.softScrim,
  },
  title: { color: colors.foreground, fontSize: 14, fontWeight: '600' },
  meta: { color: colors.mutedForeground, fontSize: 12 },
}))
