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
import { ProjectMenuContent } from './project-menu'
import { useCover } from './use-cover'

export const ProjectCard = memo(function ProjectCard({
  id,
  name,
  clipCount,
  durationUs,
  updated,
  coverUri,
  coverTimeUs,
  width,
  onOpen,
  onRename,
  onShare,
  onDelete,
}: {
  id: string
  name: string
  clipCount: number
  durationUs: number
  updated: string
  coverUri: string | undefined
  coverTimeUs: number
  width: number
  onOpen: (id: string) => void
  onRename: (id: string, name: string) => void
  onShare: (id: string) => void
  onDelete: (id: string) => void
}) {
  const [menuOpen, setMenuOpen] = useState(false)
  return (
    <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen}>
      <Pressable
        accessibilityRole='button'
        accessibilityLabel={name}
        accessibilityHint={strings.projects.openHint}
        onPress={() => onOpen(id)}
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
          {coverUri ? (
            <Cover uri={coverUri} timeUs={coverTimeUs} />
          ) : (
            <CoverPlaceholder />
          )}
          <View style={styles.badge}>
            <Text style={styles.badgeText}>{formatTimecode(durationUs)}</Text>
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
              tintColor={Colors.text}
            />
          </DropdownMenuTrigger>
        </View>
        <Text numberOfLines={1} style={styles.title}>
          {name}
        </Text>
        <Text numberOfLines={1} style={styles.meta}>
          {`${strings.projects.clipCount(clipCount)} · ${updated}`}
        </Text>
      </Pressable>
      <ProjectMenuContent
        name={name}
        onRename={() => onRename(id, name)}
        onShare={() => onShare(id)}
        onDelete={() => onDelete(id)}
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
  card: { gap: Spacing.xs },
  pressed: { opacity: 0.7 },
  cover: {
    aspectRatio: 9 / 16,
    borderRadius: 16,
    borderCurve: 'continuous',
    overflow: 'hidden',
    backgroundColor: Colors.surfaceRaised,
    marginBottom: Spacing.xs,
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
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
  },
  badgeText: {
    color: Colors.text,
    fontSize: 12,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  more: {
    position: 'absolute',
    top: Spacing.sm,
    right: Spacing.sm,
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
  },
  title: { color: Colors.text, fontSize: 15, fontWeight: '600' },
  meta: { color: Colors.textSecondary, fontSize: 12 },
})
