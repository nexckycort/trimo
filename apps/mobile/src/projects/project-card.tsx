import { formatTimecode } from '@trimo/core'
import { media, Spacing } from '@trimo/theme'
import * as Haptics from 'expo-haptics'
import { SymbolView } from 'expo-symbols'
import { memo, useState } from 'react'
import { Image, Pressable, StyleSheet, Text, View } from 'react-native'
import {
  DropdownMenu,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { strings } from '@/i18n/strings'
import { createStyles, useColors } from '@/theme/use-theme'
import type { ProjectRow } from './project-list'
import { ProjectMenuContent } from './project-menu'
import { useCover } from './use-cover'

export const ProjectCard = memo(function ProjectCard({
  project,
  updated,
  width,
  onOpen,
  onRename,
  onDuplicate,
  onShare,
  onSendToPc,
  onSaveAsTemplate,
  onDelete,
}: {
  project: ProjectRow
  updated: string
  width: number
  onOpen: (id: string) => void
  onRename: (id: string, name: string) => void
  onDuplicate: (id: string, name: string) => void
  onShare: (id: string) => void
  onSendToPc: (id: string) => void
  onSaveAsTemplate: (id: string) => void
  onDelete: (id: string) => void
}) {
  const styles = useStyles()
  const colors = useColors()
  const [menuOpen, setMenuOpen] = useState(false)
  const name = project.name
  return (
    <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen}>
      <Pressable
        accessibilityRole='button'
        accessibilityLabel={name}
        accessibilityHint={strings.projects.openHint}
        onPress={() => onOpen(project.id)}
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
          {project.coverUri ? (
            <Cover uri={project.coverUri} timeUs={project.coverTimeUs} />
          ) : (
            <CoverPlaceholder />
          )}
          <View style={styles.badge}>
            <Text style={styles.badgeText}>
              {formatTimecode(project.durationUs)}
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
              size={18}
              weight='bold'
              tintColor={media.foreground}
            />
          </DropdownMenuTrigger>
        </View>
        <View style={styles.body}>
          <Text numberOfLines={1} style={styles.title}>
            {name}
          </Text>
          <View style={styles.metaRow}>
            <SymbolView
              name={{ ios: 'video', android: 'videocam', web: 'videocam' }}
              size={16}
              tintColor={colors.mutedForeground}
            />
            <Text numberOfLines={1} style={styles.meta}>
              {`${strings.projects.clipCount(project.clipCount)} · ${updated}`}
            </Text>
          </View>
        </View>
      </Pressable>
      <ProjectMenuContent
        name={name}
        onRename={() => onRename(project.id, name)}
        onDuplicate={() => onDuplicate(project.id, name)}
        onShare={() => onShare(project.id)}
        onSendToPc={() => onSendToPc(project.id)}
        onSaveAsTemplate={() => onSaveAsTemplate(project.id)}
        onDelete={() => onDelete(project.id)}
      />
    </DropdownMenu>
  )
})

export function Cover({ uri, timeUs }: { uri: string; timeUs: number }) {
  const cover = useCover(uri, timeUs)
  if (!cover) return <CoverPlaceholder />
  return (
    <Image
      source={{ uri: cover }}
      resizeMode='cover'
      fadeDuration={150}
      style={StyleSheet.absoluteFill}
    />
  )
}

export function CoverPlaceholder() {
  const colors = useColors()
  const styles = useStyles()
  return (
    <View style={styles.placeholder}>
      <SymbolView
        name={{ ios: 'film', android: 'movie', web: 'movie' }}
        size={28}
        tintColor={colors.mutedForeground}
      />
    </View>
  )
}

const useStyles = createStyles((colors) => ({
  card: {
    borderRadius: 20,
    borderCurve: 'continuous',
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    backgroundColor: colors.card,
  },
  pressed: { opacity: 0.7 },
  cover: {
    aspectRatio: 1.08,
    backgroundColor: colors.muted,
  },
  placeholder: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge: {
    position: 'absolute',
    left: Spacing.sm,
    bottom: Spacing.sm,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 3,
    borderRadius: 10,
    borderCurve: 'continuous',
    backgroundColor: media.scrim,
  },
  badgeText: {
    color: media.foreground,
    fontSize: 13,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  more: {
    position: 'absolute',
    top: Spacing.sm,
    right: Spacing.sm,
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: media.softScrim,
  },
  body: {
    gap: Spacing.xs,
    paddingHorizontal: Spacing.md,
    paddingTop: Spacing.sm,
    paddingBottom: Spacing.md,
  },
  title: { color: colors.foreground, fontSize: 16, fontWeight: '700' },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.xs },
  meta: { flex: 1, color: colors.mutedForeground, fontSize: 13 },
}))
