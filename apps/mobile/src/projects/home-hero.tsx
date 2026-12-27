import { formatTimecode } from '@trimo/core'
import { media, Spacing } from '@trimo/theme'
import * as Haptics from 'expo-haptics'
import { SymbolView } from 'expo-symbols'
import { useState } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import {
  DropdownMenu,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { strings } from '@/i18n/strings'
import { fontFamily } from '@/theme/fonts'
import { createStyles } from '@/theme/use-theme'
import { Cover, CoverPlaceholder } from './project-card'
import type { ProjectActions, ProjectRow } from './project-list'
import { ProjectMenu } from './project-menu'
import { MORE } from './symbols'
import { HERO_COVER_SIZE } from './use-cover'

export function HomeHero({
  project,
  actions,
}: {
  project: ProjectRow
  actions: ProjectActions
}) {
  const styles = useStyles()
  const [menuOpen, setMenuOpen] = useState(false)
  const name = project.name
  return (
    <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen}>
      <View style={styles.frame}>
        <Pressable
          testID='home-hero'
          accessibilityRole='button'
          accessibilityLabel={name}
          accessibilityHint={project.unreadable ?? strings.projects.openHint}
          onPress={() => actions.open(project.id)}
          onLongPress={
            project.unreadable
              ? undefined
              : () => {
                  void Haptics.selectionAsync()
                  setMenuOpen(true)
                }
          }
          style={({ pressed }) => [
            styles.hero,
            pressed ? styles.pressed : null,
          ]}
        >
          {project.coverUri ? (
            <Cover
              uri={project.coverUri}
              timeUs={project.coverTimeUs}
              size={HERO_COVER_SIZE}
            />
          ) : (
            <CoverPlaceholder missing={!!project.unreadable} />
          )}
          <View style={styles.shade} />
          <View style={styles.caption}>
            <View style={styles.texts}>
              <Text numberOfLines={2} style={styles.title}>
                {name}
              </Text>
              <Text style={styles.duration}>
                {project.unreadable ?? formatTimecode(project.durationUs)}
              </Text>
            </View>
            <View style={styles.play}>
              <SymbolView name={PLAY} size={20} tintColor={media.foreground} />
            </View>
          </View>
        </Pressable>
        {project.unreadable ? null : (
          <DropdownMenuTrigger
            accessibilityLabel={strings.projects.moreOptions(name)}
            hitSlop={Spacing.sm}
            style={styles.more}
          >
            <SymbolView
              name={MORE}
              size={18}
              weight='bold'
              tintColor={media.foreground}
            />
          </DropdownMenuTrigger>
        )}
      </View>
      <ProjectMenu project={project} actions={actions} />
    </DropdownMenu>
  )
}

const PLAY = {
  ios: 'play.fill',
  android: 'play_arrow',
  web: 'play_arrow',
} as const

const PLAY_SIZE = 44

const useStyles = createStyles((colors) => ({
  frame: {
    aspectRatio: 1.44,
    maxHeight: 420,
    marginHorizontal: -Spacing.lg,
  },
  hero: { flex: 1, overflow: 'hidden', backgroundColor: colors.muted },
  pressed: { opacity: 0.85 },
  shade: {
    ...StyleSheet.absoluteFill,
    backgroundImage: `linear-gradient(to bottom, transparent 35%, ${media.scrim})`,
  },
  caption: {
    position: 'absolute',
    left: Spacing.xl,
    right: Spacing.xl,
    bottom: Spacing.xl,
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: Spacing.lg,
  },
  texts: { flex: 1, gap: Spacing.xs },
  title: {
    color: media.foreground,
    fontFamily: fontFamily.display,
    fontSize: 44,
    lineHeight: 50,
    textTransform: 'uppercase',
  },
  duration: {
    color: media.foreground,
    fontSize: 16,
    fontVariant: ['tabular-nums'],
  },
  play: {
    width: PLAY_SIZE,
    height: PLAY_SIZE,
    borderRadius: PLAY_SIZE / 2,
    borderWidth: 2,
    borderColor: media.foreground,
    alignItems: 'center',
    justifyContent: 'center',
  },
  more: {
    position: 'absolute',
    top: Spacing.md,
    right: Spacing.lg,
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: media.softScrim,
  },
}))
