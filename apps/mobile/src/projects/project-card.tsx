import { formatTimecode } from '@trimo/core'
import { media, Radius, Spacing } from '@trimo/theme'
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
import type { ProjectActions, ProjectRow } from './project-list'
import { ProjectMenuContent } from './project-menu'
import { MORE } from './symbols'
import { COVER_SIZE, useCover } from './use-cover'

export const ProjectCard = memo(function ProjectCard({
  project,
  updated,
  width,
  actions,
}: {
  project: ProjectRow
  updated: string
  width: number
  actions: ProjectActions
}) {
  const styles = useStyles()
  const colors = useColors()
  const [menuOpen, setMenuOpen] = useState(false)
  const name = project.name
  return (
    <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen}>
      <View style={{ width }}>
        <Pressable
          accessibilityRole='button'
          accessibilityLabel={name}
          accessibilityHint={strings.projects.openHint}
          onPress={() => actions.open(project.id)}
          onLongPress={() => {
            void Haptics.selectionAsync()
            setMenuOpen(true)
          }}
          style={({ pressed }) => (pressed ? styles.pressed : null)}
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
          </View>
          <View style={styles.body}>
            <Text numberOfLines={1} style={styles.title}>
              {name}
            </Text>
            <Text numberOfLines={1} style={styles.meta}>
              {updated}
            </Text>
          </View>
        </Pressable>
        <DropdownMenuTrigger
          accessibilityLabel={strings.projects.moreOptions(name)}
          hitSlop={Spacing.sm}
          style={[styles.more, { top: width / COVER_ASPECT + Spacing.sm }]}
        >
          <SymbolView
            name={MORE}
            size={20}
            weight='bold'
            tintColor={colors.foreground}
          />
        </DropdownMenuTrigger>
      </View>
      <ProjectMenu project={project} actions={actions} />
    </DropdownMenu>
  )
})

export function ProjectMenu({
  project,
  actions,
}: {
  project: ProjectRow
  actions: ProjectActions
}) {
  return (
    <ProjectMenuContent
      name={project.name}
      onRename={() => actions.rename(project.id, project.name)}
      onDuplicate={() => actions.duplicate(project.id, project.name)}
      onShare={() => actions.share(project.id)}
      onSendToPc={() => actions.sendToPc(project.id)}
      onSaveAsTemplate={() => actions.saveAsTemplate(project.id)}
      onDelete={() => actions.remove(project.id)}
    />
  )
}

export function Cover({
  uri,
  timeUs,
  size = COVER_SIZE,
}: {
  uri: string
  timeUs: number
  size?: number
}) {
  const cover = useCover(uri, timeUs, size)
  if (!cover) return <CoverPlaceholder missing={cover === null} />
  return (
    <Image
      source={{ uri: cover }}
      resizeMode='cover'
      fadeDuration={150}
      style={StyleSheet.absoluteFill}
    />
  )
}

export function CoverPlaceholder({ missing = false }: { missing?: boolean }) {
  const colors = useColors()
  const styles = useStyles()
  return (
    <View style={styles.placeholder}>
      <SymbolView
        name={missing ? MISSING : FILM}
        size={28}
        tintColor={colors.mutedForeground}
      />
    </View>
  )
}

const FILM = { ios: 'film', android: 'movie', web: 'movie' } as const
const MISSING = {
  ios: 'video.slash',
  android: 'videocam_off',
  web: 'videocam_off',
} as const
const MORE_SIZE = 32

const COVER_ASPECT = 1.9

const useStyles = createStyles((colors) => ({
  pressed: { opacity: 0.7 },
  cover: {
    aspectRatio: COVER_ASPECT,
    borderRadius: Radius.thumbnail,
    borderCurve: 'continuous',
    overflow: 'hidden',
    backgroundColor: colors.muted,
  },
  placeholder: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge: {
    position: 'absolute',
    right: Spacing.sm,
    bottom: Spacing.sm,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 3,
    borderRadius: Radius.clip,
    borderCurve: 'continuous',
    backgroundColor: media.scrim,
  },
  badgeText: {
    color: media.foreground,
    fontSize: 12,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  body: { gap: 2, paddingTop: Spacing.sm, paddingRight: MORE_SIZE },
  title: { color: colors.foreground, fontSize: 16, fontWeight: '700' },
  meta: { color: colors.mutedForeground, fontSize: 13 },
  more: {
    position: 'absolute',
    right: 0,
    width: MORE_SIZE,
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
}))
