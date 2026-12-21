import {
  deleteText,
  formatTimecode,
  styleText,
  type TextOverlay,
} from '@trimo/core'
import { Radius, Spacing } from '@trimo/theme'
import { SymbolView } from 'expo-symbols'
import { type ReactNode, useState } from 'react'
import { FlatList, Pressable, Text, View } from 'react-native'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuItemIcon,
  DropdownMenuItemText,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import { MIN_TOUCH } from '@/components/ui/tokens'
import { strings } from '@/i18n/strings'
import { createStyles, useColors } from '@/theme/use-theme'
import { useTool } from '../tools/tool-context'
import { CaptionBatch } from './caption-batch'

export function CaptionLines({
  captions,
  activeId,
  onActivate,
}: {
  captions: readonly TextOverlay[]
  activeId: string | null
  onActivate: (id: string) => void
}) {
  const styles = useStyles()
  const { edit, seek } = useTool()
  const [editingId, setEditingId] = useState<string | null>(null)

  const press = (caption: TextOverlay) => {
    if (caption.id === activeId) {
      setEditingId(caption.id)
      return
    }
    setEditingId(null)
    onActivate(caption.id)
    seek(caption.startUs)
  }

  const commit = (id: string, text: string) => {
    setEditingId(null)
    edit((project) => styleText(project, id, { text }))
  }

  const remove = (id: string) => edit((project) => deleteText(project, id))

  return (
    <FlatList
      data={captions}
      extraData={`${activeId}:${editingId}`}
      keyExtractor={captionKey}
      keyboardShouldPersistTaps='handled'
      contentContainerStyle={styles.list}
      ListHeaderComponent={captions.length > 0 ? <CaptionBatch /> : undefined}
      ListEmptyComponent={
        <Text style={styles.empty} maxFontSizeMultiplier={1.5}>
          {strings.captions.noLines}
        </Text>
      }
      renderItem={({ item }) => (
        <CaptionLine
          caption={item}
          active={item.id === activeId}
          onEdit={setEditingId}
          onDelete={remove}
        >
          {item.id === editingId ? (
            <CaptionEditor caption={item} onCommit={commit} />
          ) : (
            <CaptionText
              caption={item}
              active={item.id === activeId}
              onPress={press}
            />
          )}
        </CaptionLine>
      )}
    />
  )
}

function CaptionLine({
  caption,
  active,
  onEdit,
  onDelete,
  children,
}: {
  caption: TextOverlay
  active: boolean
  onEdit: (id: string) => void
  onDelete: (id: string) => void
  children: ReactNode
}) {
  const styles = useStyles()
  const colors = useColors()
  return (
    <View style={[styles.line, active ? styles.activeLine : null]}>
      {children}
      <DropdownMenu>
        <DropdownMenuTrigger
          accessibilityLabel={strings.captions.lineOptions(
            formatTimecode(caption.startUs)
          )}
          style={styles.more}
        >
          <SymbolView
            name={MORE}
            size={18}
            weight='bold'
            tintColor={
              active ? colors.primaryForeground : colors.mutedForeground
            }
          />
        </DropdownMenuTrigger>
        <DropdownMenuContent align='end'>
          <DropdownMenuItem onSelect={() => onEdit(caption.id)}>
            <DropdownMenuItemIcon name={EDIT} />
            <DropdownMenuItemText>{strings.text.edit}</DropdownMenuItemText>
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => onDelete(caption.id)}>
            <DropdownMenuItemIcon name={DELETE} />
            <DropdownMenuItemText>{strings.common.delete}</DropdownMenuItemText>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </View>
  )
}

function CaptionText({
  caption,
  active,
  onPress,
}: {
  caption: TextOverlay
  active: boolean
  onPress: (caption: TextOverlay) => void
}) {
  const styles = useStyles()
  const time = formatTimecode(caption.startUs)
  return (
    <Pressable
      accessibilityRole='button'
      accessibilityLabel={strings.captions.lineAt(time)}
      accessibilityState={{ selected: active }}
      onPress={() => onPress(caption)}
      style={styles.row}
    >
      <Text
        style={[styles.range, active ? styles.onActive : null]}
        maxFontSizeMultiplier={1.3}
      >
        {`${time} – ${formatTimecode(caption.endUs)}`}
      </Text>
      <Text
        numberOfLines={2}
        style={[styles.text, active ? styles.onActive : null]}
      >
        {caption.text}
      </Text>
    </Pressable>
  )
}

function CaptionEditor({
  caption,
  onCommit,
}: {
  caption: TextOverlay
  onCommit: (id: string, text: string) => void
}) {
  const styles = useStyles()
  return (
    <Input
      autoFocus
      defaultValue={caption.text}
      multiline
      submitBehavior='blurAndSubmit'
      returnKeyType='done'
      accessibilityLabel={strings.captions.editLines}
      onEndEditing={(event) => onCommit(caption.id, event.nativeEvent.text)}
      style={styles.input}
    />
  )
}

const captionKey = (caption: TextOverlay) => caption.id

const MORE = {
  ios: 'ellipsis',
  android: 'more_horiz',
  web: 'more_horiz',
} as const
const EDIT = { ios: 'pencil', android: 'edit', web: 'edit' } as const
const DELETE = { ios: 'trash', android: 'delete', web: 'delete' } as const

const useStyles = createStyles((colors) => ({
  list: {
    gap: Spacing.xs,
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing.md,
  },
  line: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: MIN_TOUCH,
    borderRadius: Radius.clip,
    borderCurve: 'continuous',
  },
  activeLine: { backgroundColor: colors.primary },
  row: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    minHeight: MIN_TOUCH,
    paddingLeft: Spacing.md,
  },
  range: {
    color: colors.mutedForeground,
    fontSize: 13,
    fontVariant: ['tabular-nums'],
  },
  text: { flex: 1, color: colors.foreground, fontSize: 15, fontWeight: '600' },
  onActive: { color: colors.primaryForeground },
  input: { flex: 1 },
  more: {
    width: MIN_TOUCH,
    height: MIN_TOUCH,
    alignItems: 'center',
    justifyContent: 'center',
  },
  empty: { color: colors.mutedForeground, fontSize: 13 },
}))
