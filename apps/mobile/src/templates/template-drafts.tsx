import { Spacing } from '@trimo/theme'
import { useRouter } from 'expo-router'
import { FlatList, Text, View } from 'react-native'
import { TrimoEngine } from 'trimo-engine'
import { strings } from '@/i18n/strings'
import { createStyles } from '@/theme/use-theme'
import { type Row, RowCard } from './row-card'
import { RowDialogs, useRowDialogs } from './row-dialogs'
import { deleteDraft, renameDraft, useTemplates } from './templates-store'

export function TemplateDrafts({ cardWidth }: { cardWidth: number }) {
  const styles = useStyles()
  const { push } = useRouter()
  const drafts = useTemplates((state) => state.drafts)
  const { request, close, askRename, askDelete } = useRowDialogs()
  if (drafts.length === 0) return null

  const open = (row: Row) => {
    TrimoEngine.traceBegin('open-project')
    push({ pathname: '/template-editor/[id]', params: { id: row.id } })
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
          <RowCard
            testID='template-draft'
            row={item}
            width={cardWidth}
            aspectRatio={DRAFT_ASPECT}
            onOpen={open}
            onRename={askRename}
            onDelete={askDelete}
          />
        )}
      />
      <RowDialogs
        request={request}
        onClose={close}
        onRename={renameDraft}
        onDelete={deleteDraft}
      />
    </View>
  )
}

const draftKey = (draft: Row) => draft.id

const DRAFT_ASPECT = 1.47

const useStyles = createStyles((colors) => ({
  section: { gap: Spacing.md },
  heading: { color: colors.foreground, fontSize: 20, fontWeight: '700' },
  list: { marginHorizontal: -Spacing.lg },
  content: { gap: Spacing.md, paddingHorizontal: Spacing.lg },
}))
