import {
  captionsInOrder,
  formatTimecode,
  styleText,
  type TextOverlay,
} from '@trimo/core'
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native'
import { Input } from '@/components/ui/input'
import { Colors, Spacing } from '@/constants/theme'
import { strings } from '@/i18n/strings'
import { useTool, useToolState } from '../tools/tool-context'

export const CAPTION_LINES_TOOL = 'text.captionLines'

export function CaptionLinesPanel() {
  const { edit, seek } = useTool()
  const captions = useToolState((state) => captionsInOrder(state.project))
  const commit = (id: string, text: string) =>
    edit((project) => styleText(project, id, { text }))
  return (
    <FlatList
      data={captions}
      keyExtractor={captionKey}
      keyboardShouldPersistTaps='handled'
      contentContainerStyle={styles.list}
      ListEmptyComponent={
        <Text style={styles.empty} maxFontSizeMultiplier={1.5}>
          {strings.captions.noLines}
        </Text>
      }
      renderItem={({ item }) => (
        <CaptionLine caption={item} onSeek={seek} onCommit={commit} />
      )}
    />
  )
}

function CaptionLine({
  caption,
  onSeek,
  onCommit,
}: {
  caption: TextOverlay
  onSeek: (timeUs: number) => void
  onCommit: (id: string, text: string) => void
}) {
  const time = formatTimecode(caption.startUs)
  return (
    <View style={styles.line}>
      <Pressable
        accessibilityRole='button'
        accessibilityLabel={strings.captions.lineAt(time)}
        hitSlop={8}
        onPress={() => onSeek(caption.startUs)}
        style={styles.time}
      >
        <Text style={styles.timeText} maxFontSizeMultiplier={1.3}>
          {time}
        </Text>
      </Pressable>
      <Input
        key={caption.text}
        defaultValue={caption.text}
        multiline
        submitBehavior='blurAndSubmit'
        returnKeyType='done'
        accessibilityLabel={strings.captions.editLines}
        onFocus={() => onSeek(caption.startUs)}
        onEndEditing={(event) => onCommit(caption.id, event.nativeEvent.text)}
        style={styles.input}
      />
    </View>
  )
}

const captionKey = (caption: TextOverlay) => caption.id

const styles = StyleSheet.create({
  list: {
    gap: Spacing.xs,
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing.md,
  },
  line: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  time: { minWidth: 56, minHeight: 44, justifyContent: 'center' },
  timeText: {
    color: Colors.textSecondary,
    fontSize: 13,
    fontVariant: ['tabular-nums'],
  },
  input: { flex: 1 },
  empty: { color: Colors.textSecondary, fontSize: 13 },
})
