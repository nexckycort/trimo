import { formatTimecode } from '@trimo/core'
import { Radius, Spacing } from '@trimo/theme'
import { memo } from 'react'
import { Pressable, Text, View } from 'react-native'
import { locale, strings } from '@/i18n/strings'
import { Cover, CoverPlaceholder } from '@/projects/project-card'
import type { ProjectRow } from '@/projects/project-list'
import { createRelativeDate } from '@/projects/relative-date'
import { createStyles, useColors } from '@/theme/use-theme'

const editedDate = createRelativeDate(strings.editedDate, locale)

export const ProjectOption = memo(function ProjectOption({
  project,
  loadedAt,
  onPress,
}: {
  project: ProjectRow
  loadedAt: number
  onPress: (id: string) => void
}) {
  const styles = useStyles()
  const colors = useColors()
  return (
    <Pressable
      accessibilityRole='button'
      accessibilityLabel={project.name}
      accessibilityHint={strings.sharedMedia.addHint}
      android_ripple={{ color: colors.ripple }}
      onPress={() => onPress(project.id)}
      style={({ pressed }) => [styles.row, pressed ? styles.pressed : null]}
    >
      <View style={styles.cover}>
        {project.coverUri ? (
          <Cover uri={project.coverUri} timeUs={project.coverTimeUs} />
        ) : (
          <CoverPlaceholder />
        )}
      </View>
      <View style={styles.texts}>
        <Text numberOfLines={1} style={styles.name}>
          {project.name}
        </Text>
        <Text numberOfLines={1} style={styles.meta}>
          {`${formatTimecode(project.durationUs)} · ${editedDate(project.updatedAt, loadedAt)}`}
        </Text>
      </View>
    </Pressable>
  )
})

const useStyles = createStyles((colors) => ({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    paddingVertical: Spacing.sm,
  },
  pressed: { opacity: 0.7 },
  cover: {
    width: 96,
    height: 56,
    borderRadius: Radius.thumbnail,
    borderCurve: 'continuous',
    overflow: 'hidden',
    backgroundColor: colors.muted,
  },
  texts: { flex: 1, gap: 2 },
  name: { color: colors.foreground, fontSize: 16, fontWeight: '600' },
  meta: { color: colors.mutedForeground, fontSize: 13 },
}))
