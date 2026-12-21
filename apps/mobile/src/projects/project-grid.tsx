import { Spacing } from '@trimo/theme'
import type { ReactElement } from 'react'
import { FlatList } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { locale, strings } from '@/i18n/strings'
import { TAB_BAR_CLEARANCE } from '@/shell/tab-bar'
import { useGrid } from '@/shell/use-grid'
import { createStyles } from '@/theme/use-theme'
import { ProjectCard } from './project-card'
import type { ProjectActions, ProjectRow } from './project-list'
import { createRelativeDate } from './relative-date'

const GAP = Spacing.md

const GRID = { columns: 2, minCell: 200, gap: GAP }

const editedDate = createRelativeDate(strings.editedDate, locale)

export function ProjectGrid({
  projects,
  loadedAt,
  actions,
  header,
  empty,
}: {
  projects: ProjectRow[]
  loadedAt: number
  actions: ProjectActions
  header: ReactElement
  empty?: ReactElement
}) {
  const styles = useStyles()
  const insets = useSafeAreaInsets()
  const grid = useGrid(GRID)
  return (
    <FlatList
      key={grid.columns}
      data={projects}
      numColumns={grid.columns}
      keyExtractor={projectKey}
      keyboardShouldPersistTaps='handled'
      keyboardDismissMode='on-drag'
      ListHeaderComponent={header}
      ListEmptyComponent={empty}
      columnWrapperStyle={styles.row}
      contentContainerStyle={[
        styles.list,
        { paddingBottom: insets.bottom + TAB_BAR_CLEARANCE },
      ]}
      renderItem={({ item }) => (
        <ProjectCard
          project={item}
          updated={editedDate(item.updatedAt, loadedAt)}
          width={grid.cell}
          actions={actions}
        />
      )}
    />
  )
}

const projectKey = (project: ProjectRow) => project.id

const useStyles = createStyles(() => ({
  list: { paddingHorizontal: Spacing.lg, gap: Spacing.xl },
  row: { gap: GAP },
}))
