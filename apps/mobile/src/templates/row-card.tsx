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
import type { ProjectRow } from '@/projects/project-list'
import { createStyles } from '@/theme/use-theme'

export type Row = Pick<
  ProjectRow,
  | 'unreadable'
  | 'id'
  | 'name'
  | 'clipCount'
  | 'durationUs'
  | 'coverUri'
  | 'coverTimeUs'
>

export const RowCard = memo(function RowCard({
  row,
  width,
  aspectRatio,
  meta,
  hint,
  testID,
  onOpen,
  onRename,
  onDelete,
}: {
  row: Row
  width: number
  aspectRatio: number
  meta?: string
  hint?: string
  testID?: string
  onOpen: (row: Row) => void
  onRename: (id: string, name: string) => void
  onDelete: (id: string) => void
}) {
  const styles = useStyles()
  const [menuOpen, setMenuOpen] = useState(false)
  const name = row.name
  return (
    <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen}>
      <Pressable
        testID={testID}
        accessibilityRole='button'
        accessibilityLabel={name}
        accessibilityHint={row.unreadable ?? hint}
        onPress={() => onOpen(row)}
        onLongPress={
          row.unreadable
            ? undefined
            : () => {
                void Haptics.selectionAsync()
                setMenuOpen(true)
              }
        }
        style={({ pressed }) => [
          styles.card,
          { width },
          pressed ? styles.pressed : null,
        ]}
      >
        <View style={[styles.cover, { aspectRatio }]}>
          {row.coverUri ? (
            <Cover uri={row.coverUri} timeUs={row.coverTimeUs} />
          ) : (
            <CoverPlaceholder missing={!!row.unreadable} />
          )}
          {row.unreadable ? null : (
            <>
              <View style={styles.badge}>
                <Text style={styles.badgeText}>
                  {formatTimecode(row.durationUs)}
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
            </>
          )}
        </View>
        <Text numberOfLines={1} style={styles.title}>
          {name}
        </Text>
        {row.unreadable || meta ? (
          <Text numberOfLines={1} style={styles.meta}>
            {row.unreadable ?? meta}
          </Text>
        ) : null}
      </Pressable>
      <DropdownMenuContent align='start'>
        <DropdownMenuLabel>{name}</DropdownMenuLabel>
        <DropdownMenuItem onSelect={() => onRename(row.id, name)}>
          <DropdownMenuItemIcon name={RENAME_ICON} />
          <DropdownMenuItemText>{strings.projects.rename}</DropdownMenuItemText>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          variant='destructive'
          onSelect={() => onDelete(row.id)}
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
  title: { color: colors.foreground, fontSize: 15, fontWeight: '600' },
  meta: { color: colors.mutedForeground, fontSize: 12 },
}))
