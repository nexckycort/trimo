import { Spacing } from '@trimo/theme'
import { FlatList, Text, View } from 'react-native'
import { strings } from '@/i18n/strings'
import { useGrid } from '@/shell/use-grid'
import { createStyles } from '@/theme/use-theme'
import { type Row, RowCard } from './row-card'
import { RowDialogs, useRowDialogs } from './row-dialogs'
import {
  deleteTemplateRow,
  renameTemplateRow,
  useTemplates,
} from './templates-store'

export function MyTemplates({
  bottomSpace,
  onUse,
}: {
  bottomSpace: number
  onUse: (row: Row) => void
}) {
  const styles = useStyles()
  const grid = useGrid(GRID)
  const rows = useTemplates((state) => state.rows)
  const { request, close, askRename, askDelete } = useRowDialogs()
  return (
    <>
      <FlatList
        key={grid.columns}
        data={rows}
        numColumns={grid.columns}
        keyExtractor={templateKey}
        ListEmptyComponent={
          <View style={styles.empty}>
            <Text style={styles.emptyTitle}>
              {strings.templates.emptyTitle}
            </Text>
            <Text style={styles.emptyHint}>{strings.templates.emptyHint}</Text>
          </View>
        }
        columnWrapperStyle={styles.row}
        contentContainerStyle={[styles.list, { paddingBottom: bottomSpace }]}
        renderItem={({ item }) => (
          <RowCard
            row={item}
            width={grid.cell}
            aspectRatio={TEMPLATE_ASPECT}
            meta={strings.templates.slotCount(item.clipCount)}
            hint={strings.templates.openHint}
            onOpen={onUse}
            onRename={askRename}
            onDelete={askDelete}
          />
        )}
      />
      <RowDialogs
        request={request}
        words={strings.templates}
        onClose={close}
        onRename={renameTemplateRow}
        onDelete={deleteTemplateRow}
      />
    </>
  )
}

const templateKey = (row: Row) => row.id

const TEMPLATE_ASPECT = 0.75
const GAP = Spacing.md
const GRID = { columns: 2, minCell: 150, gap: GAP }

const useStyles = createStyles((colors) => ({
  list: { gap: Spacing.lg, padding: Spacing.lg },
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
