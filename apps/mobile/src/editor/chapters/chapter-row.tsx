import { type Chapter, formatChapter } from '@trimo/core'
import { Spacing } from '@trimo/theme'
import { memo } from 'react'
import { Text, View } from 'react-native'
import { Button, ButtonIcon } from '@/components/ui/button'
import { font } from '@/components/ui/tokens'
import { strings } from '@/i18n/strings'
import { createStyles } from '@/theme/use-theme'
import { useTool } from '../tools/tool-context'
import type { ToolContextValue } from '../tools/types'

const labels = strings.chapters
const JUMP = { ios: 'location', android: 'near_me', web: 'near_me' } as const
const EDIT = { ios: 'pencil', android: 'edit', web: 'edit' } as const
const DELETE = { ios: 'trash', android: 'delete', web: 'delete' } as const

export const ChapterRow = memo(function ChapterRow({
  chapter,
  available,
  disabled,
  onJump,
  onEdit,
  onRemove,
}: {
  chapter: Chapter
  available: boolean
  disabled: boolean
  onJump: (chapter: Chapter, tool: ToolContextValue) => void
  onEdit: (chapter: Chapter, tool: ToolContextValue) => void
  onRemove: (chapter: Chapter) => void
}) {
  const styles = useStyles()
  const tool = useTool()
  return (
    <View style={styles.row}>
      <View style={styles.info}>
        <Text
          style={styles.title}
          numberOfLines={2}
          maxFontSizeMultiplier={1.5}
        >
          {chapter.title}
        </Text>
        <Text
          style={available ? styles.hint : styles.error}
          maxFontSizeMultiplier={1.5}
        >
          {formatChapter(chapter.timeUs, 'ms')}
          {available ? '' : ` · ${labels.pastEnd}`}
        </Text>
      </View>
      <Button
        size='icon'
        variant='ghost'
        accessibilityLabel={labels.jump(chapter.title)}
        disabled={!available}
        onPress={() => onJump(chapter, tool)}
      >
        <ButtonIcon name={JUMP} />
      </Button>
      <Button
        size='icon'
        variant='ghost'
        accessibilityLabel={labels.edit(chapter.title)}
        disabled={disabled}
        onPress={() => onEdit(chapter, tool)}
      >
        <ButtonIcon name={EDIT} />
      </Button>
      <Button
        size='icon'
        variant='ghost'
        accessibilityLabel={labels.remove(chapter.title)}
        disabled={disabled}
        onPress={() => onRemove(chapter)}
      >
        <ButtonIcon name={DELETE} />
      </Button>
    </View>
  )
})

const useStyles = createStyles((colors) => ({
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.xs },
  info: { flex: 1, paddingVertical: Spacing.sm },
  title: { ...font.body, color: colors.foreground },
  hint: { ...font.label, color: colors.mutedForeground },
  error: { ...font.label, color: colors.destructive },
}))
