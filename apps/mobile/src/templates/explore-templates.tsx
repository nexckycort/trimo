import {
  formatTimecode,
  MAX_BURST_PICKS,
  MAX_NESTED_PHOTOS,
  MAX_NESTED_VIDEOS,
  MAX_TUNNEL_PICKS,
  NESTED_PHOTOS_ID,
  NESTED_VIDEOS_ID,
  YEAR_BURST_ID,
  YEAR_END_DURATION_US,
  YEAR_END_ID,
  YEAR_END_SLOTS,
  YEAR_TUNNEL_ID,
} from '@trimo/core'
import { Spacing } from '@trimo/theme'
import { ScrollView, Text, View } from 'react-native'
import { strings } from '@/i18n/strings'
import {
  NESTED_PHOTOS_COVER,
  NESTED_VIDEOS_COVER,
  YEAR_BURST_COVER,
  YEAR_END_COVER,
  YEAR_TUNNEL_COVER,
} from '@/lib/built-in-templates'
import { useGrid } from '@/shell/use-grid'
import { createStyles } from '@/theme/use-theme'
import { BuiltInCard } from './built-in-card'
import { TemplateDrafts } from './template-drafts'
import type { TemplateRow } from './template-row'

export function ExploreTemplates({
  bottomSpace,
  onUse,
}: {
  bottomSpace: number
  onUse: (row: Pick<TemplateRow, 'id' | 'clipCount'>) => void
}) {
  const styles = useStyles()
  const grid = useGrid(GRID)
  return (
    <ScrollView
      contentContainerStyle={[styles.content, { paddingBottom: bottomSpace }]}
    >
      <TemplateDrafts cardWidth={grid.cell} />
      <View style={styles.section}>
        <Text style={styles.heading} accessibilityRole='header'>
          {strings.templates.forYou}
        </Text>
        <View style={styles.cards}>
          <BuiltInCard
            testID='template-year-end'
            width={grid.cell}
            cover={YEAR_END_COVER}
            symbol={CLOCK}
            detail={formatTimecode(YEAR_END_DURATION_US)}
            texts={strings.templates.yearEnd}
            onPress={() => onUse(YEAR_END)}
          />
          <BuiltInCard
            testID='template-year-burst'
            width={grid.cell}
            cover={YEAR_BURST_COVER}
            symbol={PHOTO}
            detail={strings.templates.yearBurst.size}
            texts={strings.templates.yearBurst}
            onPress={() => onUse(YEAR_BURST)}
          />
          <BuiltInCard
            testID='template-year-tunnel'
            width={grid.cell}
            cover={YEAR_TUNNEL_COVER}
            symbol={FILM}
            detail={strings.templates.yearTunnel.size}
            texts={strings.templates.yearTunnel}
            onPress={() => onUse(YEAR_TUNNEL)}
          />
          <BuiltInCard
            testID='template-nested-photos'
            width={grid.cell}
            cover={NESTED_PHOTOS_COVER}
            symbol={PHOTO}
            detail={strings.templates.nestedPhotos.size}
            texts={strings.templates.nestedPhotos}
            onPress={() => onUse(NESTED_PHOTOS)}
          />
          <BuiltInCard
            testID='template-nested-videos'
            width={grid.cell}
            cover={NESTED_VIDEOS_COVER}
            symbol={FILM}
            detail={strings.templates.nestedVideos.size}
            texts={strings.templates.nestedVideos}
            onPress={() => onUse(NESTED_VIDEOS)}
          />
        </View>
      </View>
    </ScrollView>
  )
}

const NESTED_PHOTOS = { id: NESTED_PHOTOS_ID, clipCount: MAX_NESTED_PHOTOS }
const NESTED_VIDEOS = { id: NESTED_VIDEOS_ID, clipCount: MAX_NESTED_VIDEOS }
const YEAR_BURST = { id: YEAR_BURST_ID, clipCount: MAX_BURST_PICKS }
const YEAR_TUNNEL = { id: YEAR_TUNNEL_ID, clipCount: MAX_TUNNEL_PICKS }
const YEAR_END = { id: YEAR_END_ID, clipCount: YEAR_END_SLOTS }
const CLOCK = { ios: 'clock', android: 'schedule', web: 'schedule' } as const
const PHOTO = { ios: 'photo', android: 'image', web: 'image' } as const
const FILM = { ios: 'film', android: 'movie', web: 'movie' } as const
const GAP = Spacing.md
const GRID = { columns: 2, minCell: 220, gap: GAP }

const useStyles = createStyles((colors) => ({
  content: { gap: Spacing.xl, padding: Spacing.lg },
  section: { gap: Spacing.md },
  heading: { color: colors.foreground, fontSize: 20, fontWeight: '700' },
  cards: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: GAP,
    rowGap: Spacing.lg,
  },
}))
