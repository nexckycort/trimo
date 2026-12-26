import { formatTimecode } from '@trimo/core'
import { media, Spacing } from '@trimo/theme'
import { useRouter } from 'expo-router'
import { memo } from 'react'
import { FlatList, Pressable, Text, View } from 'react-native'
import { TrimoEngine } from 'trimo-engine'
import { strings } from '@/i18n/strings'
import { Cover, CoverPlaceholder } from '@/projects/project-card'
import type { ProjectRow } from '@/projects/project-list'
import { createStyles } from '@/theme/use-theme'
import { useTemplates } from './templates-store'

export function TemplateDrafts() {
  const styles = useStyles()
  const { push } = useRouter()
  const drafts = useTemplates((state) => state.drafts)
  if (drafts.length === 0) return null

  const open = (id: string) => {
    TrimoEngine.traceBegin('open-project')
    push({ pathname: '/template-editor/[id]', params: { id } })
  }

  return (
    <View style={styles.section}>
      <Text style={styles.heading} accessibilityRole='header'>
        {strings.templates.drafts}
      </Text>
      <FlatList
        horizontal
        data={drafts}
        keyExtractor={draftKey}
        showsHorizontalScrollIndicator={false}
        style={styles.list}
        contentContainerStyle={styles.content}
        renderItem={({ item }) => (
          <DraftCard
            id={item.id}
            name={item.name}
            durationUs={item.durationUs}
            coverUri={item.coverUri}
            coverTimeUs={item.coverTimeUs}
            onOpen={open}
          />
        )}
      />
    </View>
  )
}

const DraftCard = memo(function DraftCard({
  id,
  name,
  durationUs,
  coverUri,
  coverTimeUs,
  onOpen,
}: Pick<
  ProjectRow,
  'id' | 'name' | 'durationUs' | 'coverUri' | 'coverTimeUs'
> & {
  onOpen: (id: string) => void
}) {
  const styles = useStyles()
  return (
    <Pressable
      testID='template-draft'
      accessibilityRole='button'
      accessibilityLabel={name}
      onPress={() => onOpen(id)}
      style={({ pressed }) => [styles.card, pressed ? styles.pressed : null]}
    >
      <View style={styles.cover}>
        {coverUri ? (
          <Cover uri={coverUri} timeUs={coverTimeUs} />
        ) : (
          <CoverPlaceholder />
        )}
        <Text style={styles.duration}>{formatTimecode(durationUs)}</Text>
      </View>
      <Text numberOfLines={1} style={styles.name}>
        {name}
      </Text>
    </Pressable>
  )
})

const draftKey = (draft: ProjectRow) => draft.id

const useStyles = createStyles((colors) => ({
  section: { gap: Spacing.md, paddingBottom: Spacing.xl },
  heading: { color: colors.foreground, fontSize: 20, fontWeight: '700' },
  list: { marginHorizontal: -Spacing.lg },
  content: { gap: Spacing.md, paddingHorizontal: Spacing.lg },
  card: { width: 104, gap: Spacing.xs },
  pressed: { opacity: 0.7 },
  cover: {
    aspectRatio: 0.75,
    borderRadius: 16,
    borderCurve: 'continuous',
    overflow: 'hidden',
    backgroundColor: colors.muted,
  },
  duration: {
    position: 'absolute',
    left: Spacing.xs,
    bottom: Spacing.xs,
    paddingHorizontal: Spacing.xs,
    paddingVertical: 2,
    borderRadius: 8,
    borderCurve: 'continuous',
    overflow: 'hidden',
    backgroundColor: media.scrim,
    color: media.foreground,
    fontSize: 12,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  name: { color: colors.foreground, fontSize: 14, fontWeight: '600' },
}))
