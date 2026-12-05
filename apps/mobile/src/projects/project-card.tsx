import { formatTimecode } from '@trimo/core'
import * as Haptics from 'expo-haptics'
import { SymbolView } from 'expo-symbols'
import { memo, useState } from 'react'
import { Image, Pressable, StyleSheet, Text, View } from 'react-native'
import {
  DropdownMenu,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Colors, Spacing } from '@/constants/theme'
import { strings } from '@/i18n/strings'
import type { ProjectRow } from './project-list'
import { ProjectMenuContent } from './project-menu'
import { useCover } from './use-cover'

export const ProjectCard = memo(function ProjectCard({
  project,
  updated,
  width,
  onOpen,
  onRename,
  onShare,
  onDelete,
}: {
  project: ProjectRow
  updated: string
  width: number
  onOpen: (id: string) => void
  onRename: (id: string, name: string) => void
  onShare: (id: string) => void
  onDelete: (id: string) => void
}) {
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
              tintColor={Colors.text}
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
              tintColor={Colors.textSecondary}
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
        onShare={() => onShare(project.id)}
        onDelete={() => onDelete(project.id)}
      />
    </DropdownMenu>
  )
})

function Cover({ uri, timeUs }: { uri: string; timeUs: number }) {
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

function CoverPlaceholder() {
  return (
    <View style={styles.placeholder}>
      <SymbolView
        name={{ ios: 'film', android: 'movie', web: 'movie' }}
        size={28}
        tintColor={Colors.textSecondary}
      />
    </View>
  )
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 20,
    borderCurve: 'continuous',
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
  },
  pressed: { opacity: 0.7 },
  cover: {
    aspectRatio: 1.08,
    backgroundColor: Colors.surfaceRaised,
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
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
  },
  badgeText: {
    color: Colors.text,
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
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
  },
  body: {
    gap: Spacing.xs,
    paddingHorizontal: Spacing.md,
    paddingTop: Spacing.sm,
    paddingBottom: Spacing.md,
  },
  title: { color: Colors.text, fontSize: 16, fontWeight: '700' },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.xs },
  meta: { flex: 1, color: Colors.textSecondary, fontSize: 13 },
})
