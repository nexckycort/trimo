import { isDecoration, styleText, type TextOverlay } from '@trimo/core'
import { Spacing } from '@trimo/theme'
import { SymbolView } from 'expo-symbols'
import { useState } from 'react'
import { FlatList, Pressable, Text } from 'react-native'
import { useProject } from '@/editor/editor-store'
import { TextDialog } from '@/editor/text/text-dialog'
import { useTool } from '@/editor/tools/tool-context'
import { strings } from '@/i18n/strings'
import { createStyles, useColors } from '@/theme/use-theme'

export function TextTab() {
  const styles = useStyles()
  const colors = useColors()
  const { edit, seek } = useTool()
  const texts = useProject().texts.filter((text) => !isDecoration(text))
  const [editingId, setEditingId] = useState<string | null>(null)
  const editing = texts.find((text) => text.id === editingId)

  if (texts.length === 0)
    return <Text style={styles.empty}>{strings.templates.noTexts}</Text>
  return (
    <>
      <FlatList
        data={texts}
        keyExtractor={textKey}
        contentContainerStyle={styles.list}
        renderItem={({ item }) => (
          <Pressable
            accessibilityRole='button'
            accessibilityHint={strings.text.edit}
            onPress={() => {
              seek(item.startUs)
              setEditingId(item.id)
            }}
            style={({ pressed }) => [
              styles.row,
              pressed ? styles.pressed : null,
            ]}
          >
            <Text style={styles.label} numberOfLines={1}>
              {item.text}
            </Text>
            <SymbolView
              name={EDIT}
              size={18}
              tintColor={colors.mutedForeground}
            />
          </Pressable>
        )}
      />
      <TextDialog
        open={editing !== undefined}
        text={editing?.text ?? ''}
        onOpenChange={(open) => {
          if (!open) setEditingId(null)
        }}
        onSubmit={(value) => {
          if (editing)
            edit((current) => styleText(current, editing.id, { text: value }))
          setEditingId(null)
        }}
      />
    </>
  )
}

const textKey = (text: TextOverlay) => text.id

const EDIT = { ios: 'pencil', android: 'edit', web: 'edit' } as const

const useStyles = createStyles((colors) => ({
  list: { gap: Spacing.sm, paddingHorizontal: Spacing.lg },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: 12,
    borderCurve: 'continuous',
    backgroundColor: colors.card,
  },
  pressed: { opacity: 0.7 },
  label: { flex: 1, color: colors.foreground, fontSize: 15 },
  empty: {
    color: colors.mutedForeground,
    fontSize: 14,
    textAlign: 'center',
    padding: Spacing.lg,
  },
}))
