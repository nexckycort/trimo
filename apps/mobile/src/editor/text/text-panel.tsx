import {
  deleteText,
  setTextPlacementAt,
  styleText,
  type TextStyle,
} from '@trimo/core'
import * as Haptics from 'expo-haptics'
import { SymbolView } from 'expo-symbols'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import type { SharedValue } from 'react-native-reanimated'
import { PromptDialog } from '@/components/prompt-dialog'
import { Colors, Spacing } from '@/constants/theme'
import { strings } from '@/i18n/strings'
import { useEditor } from '../editor-store'
import { TextStyleOptions } from './text-style-options'

export function TextPanel({ playheadUs }: { playheadUs: SharedValue<number> }) {
  const text = useEditor((state) =>
    state.history.present.texts.find(
      (candidate) => candidate.id === state.selectedTextId
    )
  )
  const editing = useEditor((state) => state.editingText)
  const edit = useEditor((state) => state.edit)
  const selectText = useEditor((state) => state.selectText)
  const setEditingText = useEditor((state) => state.setEditingText)
  if (!text) return null

  const restyle = (style: TextStyle) => {
    const timeUs = playheadUs.get()
    edit((current) =>
      style.size === undefined
        ? styleText(current, text.id, style)
        : setTextPlacementAt(current, text.id, timeUs, { size: style.size })
    )
  }

  return (
    <View style={styles.panel}>
      <View style={styles.row}>
        <Pressable
          accessibilityRole='button'
          accessibilityLabel={strings.text.edit}
          accessibilityHint={text.text}
          onPress={() => setEditingText(true)}
          style={styles.content}
        >
          <SymbolView
            name={{ ios: 'pencil', android: 'edit', web: 'edit' }}
            size={16}
            tintColor={Colors.textSecondary}
          />
          <Text style={styles.contentText} numberOfLines={1}>
            {text.text}
          </Text>
        </Pressable>
        <Pressable
          accessibilityRole='switch'
          accessibilityLabel={strings.text.background}
          accessibilityState={{ checked: text.background }}
          onPress={() => restyle({ background: !text.background })}
          style={[styles.chip, text.background ? styles.chipOn : null]}
        >
          <Text style={styles.chipLabel}>{strings.text.background}</Text>
        </Pressable>
        <Pressable
          accessibilityRole='button'
          accessibilityLabel={strings.text.delete}
          hitSlop={8}
          onPress={() => {
            void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium)
            edit((current) => deleteText(current, text.id))
            selectText(null)
          }}
        >
          <SymbolView
            name={{ ios: 'trash', android: 'delete', web: 'delete' }}
            size={20}
            tintColor={Colors.destructive}
          />
        </Pressable>
      </View>
      <TextStyleOptions text={text} onChange={restyle} />
      {editing ? (
        <PromptDialog
          title={strings.text.edit}
          initialValue={text.text}
          onCancel={() => setEditingText(false)}
          onSubmit={(value) => {
            restyle({ text: value })
            setEditingText(false)
          }}
        />
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  panel: {
    position: 'absolute',
    top: Spacing.sm,
    left: Spacing.lg,
    right: Spacing.lg,
    gap: Spacing.sm,
    padding: Spacing.md,
    borderRadius: 14,
    backgroundColor: Colors.surfaceRaised,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  content: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    minHeight: 32,
  },
  contentText: { flex: 1, color: Colors.text, fontSize: 15 },
  chip: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs + 2,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  chipOn: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  chipLabel: { color: Colors.text, fontSize: 13, fontWeight: '600' },
})
