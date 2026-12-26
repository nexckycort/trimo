import {
  formatTimecode,
  MAX_NESTED_PHOTOS,
  NESTED_PHOTOS_ID,
  YEAR_END_DURATION_US,
  YEAR_END_ID,
  YEAR_END_SLOTS,
} from '@trimo/core'
import { Spacing } from '@trimo/theme'
import { useFocusEffect, useRouter } from 'expo-router'
import { useCallback, useState } from 'react'
import { FlatList, Text, View } from 'react-native'
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context'
import { strings } from '@/i18n/strings'
import { NESTED_PHOTOS_POSTER, YEAR_END_POSTER } from '@/lib/built-in-templates'
import { DeleteDialog } from '@/projects/delete-dialog'
import { RenameDialog } from '@/projects/rename-dialog'
import { TAB_BAR_CLEARANCE } from '@/shell/tab-bar'
import { useGrid } from '@/shell/use-grid'
import { createStyles } from '@/theme/use-theme'
import { BuiltInCard } from './built-in-card'
import { TemplateCard } from './template-card'
import { TemplateDrafts } from './template-drafts'
import type { TemplateRow } from './template-row'
import {
  deleteTemplateRow,
  pickForTemplate,
  refreshDrafts,
  refreshTemplates,
  renameTemplateRow,
  useTemplates,
} from './templates-store'

export function TemplatesScreen() {
  const styles = useStyles()
  const insets = useSafeAreaInsets()
  const grid = useGrid(GRID)
  const { push } = useRouter()
  const rows = useTemplates((state) => state.rows)
  const [renaming, setRenaming] = useState({ id: '', name: '', open: false })
  const [deleting, setDeleting] = useState({ id: '', open: false })

  useFocusEffect(
    useCallback(() => {
      void refreshTemplates()
      void refreshDrafts()
    }, [])
  )

  const openTemplate = async (row: Pick<TemplateRow, 'id' | 'clipCount'>) => {
    await pickForTemplate(row)
    push({ pathname: '/template/[id]', params: { id: row.id } })
  }
  const askRename = (id: string, name: string) =>
    setRenaming({ id, name, open: true })
  const askDelete = (id: string) => setDeleting({ id, open: true })

  return (
    <SafeAreaView edges={EDGES} style={styles.screen}>
      <FlatList
        key={grid.columns}
        data={rows}
        numColumns={grid.columns}
        keyExtractor={templateKey}
        ListHeaderComponent={
          <View>
            <Text style={styles.title} accessibilityRole='header'>
              {strings.templates.title}
            </Text>
            <TemplateDrafts />
            <View style={styles.builtIn}>
              <BuiltInCard
                testID='template-year-end'
                poster={YEAR_END_POSTER}
                badge={formatTimecode(YEAR_END_DURATION_US)}
                texts={strings.templates.yearEnd}
                onPress={() => openTemplate(YEAR_END)}
              />
              <BuiltInCard
                testID='template-nested-photos'
                poster={NESTED_PHOTOS_POSTER}
                badge={strings.templates.nestedPhotos.size}
                texts={strings.templates.nestedPhotos}
                onPress={() => openTemplate(NESTED_PHOTOS)}
              />
            </View>
            {rows.length > 0 ? (
              <Text style={styles.section} accessibilityRole='header'>
                {strings.templates.mine}
              </Text>
            ) : null}
          </View>
        }
        ListEmptyComponent={
          <View style={styles.empty}>
            <Text style={styles.emptyTitle}>
              {strings.templates.emptyTitle}
            </Text>
            <Text style={styles.emptyHint}>{strings.templates.emptyHint}</Text>
          </View>
        }
        columnWrapperStyle={styles.row}
        contentContainerStyle={[
          styles.list,
          { paddingBottom: insets.bottom + TAB_BAR_CLEARANCE },
        ]}
        renderItem={({ item }) => (
          <TemplateCard
            template={item}
            width={grid.cell}
            onUse={openTemplate}
            onRename={askRename}
            onDelete={askDelete}
          />
        )}
      />
      <RenameDialog
        open={renaming.open}
        name={renaming.name}
        title={strings.templates.renameTitle}
        onOpenChange={(open) =>
          setRenaming((current) => ({ ...current, open }))
        }
        onRename={(name) => {
          setRenaming((current) => ({ ...current, open: false }))
          renameTemplateRow(renaming.id, name)
        }}
      />
      <DeleteDialog
        open={deleting.open}
        title={strings.templates.deleteTitle}
        message={strings.templates.deleteMessage}
        onOpenChange={(open) =>
          setDeleting((current) => ({ ...current, open }))
        }
        onDelete={() => deleteTemplateRow(deleting.id)}
      />
    </SafeAreaView>
  )
}

const templateKey = (row: TemplateRow) => row.id

const NESTED_PHOTOS = { id: NESTED_PHOTOS_ID, clipCount: MAX_NESTED_PHOTOS }
const YEAR_END = { id: YEAR_END_ID, clipCount: YEAR_END_SLOTS }
const GAP = Spacing.md
const GRID = { columns: 3, minCell: 150, gap: GAP }
const EDGES = ['top'] as const

const useStyles = createStyles((colors) => ({
  screen: { flex: 1, backgroundColor: colors.background },
  title: {
    color: colors.foreground,
    fontSize: 34,
    fontWeight: '700',
    paddingTop: Spacing.md,
    paddingBottom: Spacing.lg,
  },
  section: {
    color: colors.foreground,
    fontSize: 20,
    fontWeight: '700',
    paddingTop: Spacing.xl,
  },
  builtIn: { gap: Spacing.lg },
  list: { gap: GAP, paddingHorizontal: Spacing.lg },
  row: { gap: GAP },
  empty: { gap: Spacing.sm, paddingTop: Spacing.xl, alignItems: 'center' },
  emptyTitle: {
    color: colors.foreground,
    fontSize: 17,
    fontWeight: '600',
    textAlign: 'center',
  },
  emptyHint: {
    color: colors.mutedForeground,
    fontSize: 15,
    textAlign: 'center',
  },
}))
