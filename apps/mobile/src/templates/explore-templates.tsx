import {
  formatTimecode,
  MAX_NESTED_PHOTOS,
  NESTED_PHOTOS_ID,
  YEAR_END_DURATION_US,
  YEAR_END_ID,
  YEAR_END_SLOTS,
} from '@trimo/core'
import { Spacing } from '@trimo/theme'
import { ScrollView, Text, View } from 'react-native'
import { strings } from '@/i18n/strings'
import { NESTED_PHOTOS_POSTER, YEAR_END_POSTER } from '@/lib/built-in-templates'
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
            poster={YEAR_END_POSTER}
            symbol={CLOCK}
            detail={formatTimecode(YEAR_END_DURATION_US)}
            texts={strings.templates.yearEnd}
            onPress={() => onUse(YEAR_END)}
          />
          <BuiltInCard
            testID='template-nested-photos'
            width={grid.cell}
            poster={NESTED_PHOTOS_POSTER}
            symbol={PHOTO}
            detail={strings.templates.nestedPhotos.size}
            texts={strings.templates.nestedPhotos}
            onPress={() => onUse(NESTED_PHOTOS)}
          />
        </View>
      </View>
    </ScrollView>
  )
}

const NESTED_PHOTOS = { id: NESTED_PHOTOS_ID, clipCount: MAX_NESTED_PHOTOS }
const YEAR_END = { id: YEAR_END_ID, clipCount: YEAR_END_SLOTS }
const CLOCK = { ios: 'clock', android: 'schedule', web: 'schedule' } as const
const PHOTO = { ios: 'photo', android: 'image', web: 'image' } as const
const GAP = Spacing.md
const GRID = { columns: 2, minCell: 220, gap: GAP }

const useStyles = createStyles((colors) => ({
  content: { gap: Spacing.xl, padding: Spacing.lg },
  section: { gap: Spacing.md },
  heading: { color: colors.foreground, fontSize: 20, fontWeight: '700' },
  cards: { flexDirection: 'row', flexWrap: 'wrap', gap: GAP },
}))
