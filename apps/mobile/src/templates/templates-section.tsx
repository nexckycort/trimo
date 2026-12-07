import { Spacing } from '@trimo/theme'
import { useFocusEffect, useRouter } from 'expo-router'
import { useCallback, useState } from 'react'
import { FlatList, Text, View } from 'react-native'
import { strings } from '@/i18n/strings'
import { DeleteDialog } from '@/projects/delete-dialog'
import { RenameDialog } from '@/projects/rename-dialog'
import { createStyles } from '@/theme/use-theme'
import { TemplateCard } from './template-card'
import type { TemplateRow } from './template-row'
import {
  deleteTemplateRow,
  pickForTemplate,
  refreshTemplates,
  renameTemplateRow,
  useTemplates,
} from './templates-store'

export function TemplatesSection() {
  const styles = useStyles()
  const { push } = useRouter()
  const rows = useTemplates((state) => state.rows)
  const [renaming, setRenaming] = useState({ id: '', name: '', open: false })
  const [deleting, setDeleting] = useState({ id: '', open: false })

  useFocusEffect(
    useCallback(() => {
      void refreshTemplates()
    }, [])
  )

  const openTemplate = async (row: TemplateRow) => {
    await pickForTemplate(row)
    push({ pathname: '/template/[id]', params: { id: row.id } })
  }
  const askRename = (id: string, name: string) =>
    setRenaming({ id, name, open: true })
  const askDelete = (id: string) => setDeleting({ id, open: true })

  if (rows.length === 0) return null
  return (
    <View style={styles.section}>
      <Text style={styles.title} accessibilityRole='header'>
        {strings.templates.title}
      </Text>
      <FlatList
        horizontal
        data={rows}
        keyExtractor={templateKey}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.list}
        style={styles.bleed}
        renderItem={({ item }) => (
          <TemplateCard
            template={item}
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
    </View>
  )
}

const templateKey = (row: TemplateRow) => row.id

const useStyles = createStyles((colors) => ({
  section: { gap: Spacing.sm, paddingBottom: Spacing.md },
  title: { color: colors.foreground, fontSize: 18, fontWeight: '700' },
  bleed: { marginHorizontal: -Spacing.lg },
  list: { gap: Spacing.md, paddingHorizontal: Spacing.lg },
}))
