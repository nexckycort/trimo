import { addText, EMOJI_CATEGORIES } from '@trimo/core'
import { Spacing } from '@trimo/theme'
import { randomUUID } from 'expo-crypto'
import { useState } from 'react'
import {
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native'
import {
  ToggleGroup,
  ToggleGroupItem,
  ToggleGroupItemIcon,
} from '@/components/ui/toggle-group'
import { strings } from '@/i18n/strings'
import { revealAddedText } from '../text/reveal-added-text'
import { useTool } from '../tools/tool-context'
import { EMOJI_SYMBOLS } from './emoji'

const CELL = 48
const EMOJI_SIZE = 0.15

export function EmojiPanel() {
  const { edit, playheadUs, select, closePanel } = useTool()
  const [categoryKey, setCategoryKey] = useState<string>(
    EMOJI_CATEGORIES[0].key
  )
  const columns = Math.max(
    1,
    Math.floor((useWindowDimensions().width - Spacing.lg * 2) / CELL)
  )
  const category =
    EMOJI_CATEGORIES.find((candidate) => candidate.key === categoryKey) ??
    EMOJI_CATEGORIES[0]

  const place = (emoji: string) => {
    const textId = randomUUID()
    edit((project) =>
      addText(project, textId, playheadUs.get(), emoji, {
        size: EMOJI_SIZE,
        background: false,
      })
    )
    revealAddedText(textId, playheadUs)
    closePanel()
    select({ scope: 'text', id: textId })
  }

  return (
    <View style={styles.panel}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.categories}
      >
        <ToggleGroup
          type='single'
          value={category.key}
          accessibilityLabel={strings.stickers.emoji}
          onValueChange={setCategoryKey}
        >
          {EMOJI_CATEGORIES.map((option) => (
            <ToggleGroupItem
              key={option.key}
              value={option.key}
              accessibilityLabel={strings.stickers.categories[option.key]}
            >
              <ToggleGroupItemIcon name={EMOJI_SYMBOLS[option.key]} />
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </ScrollView>
      <FlatList
        key={`${category.key}-${columns}`}
        data={category.emoji}
        numColumns={columns}
        keyExtractor={emojiKey}
        getItemLayout={rowLayout}
        initialNumToRender={columns * 6}
        contentContainerStyle={styles.grid}
        renderItem={({ item }) => <EmojiCell emoji={item} onPress={place} />}
      />
    </View>
  )
}

function EmojiCell({
  emoji,
  onPress,
}: {
  emoji: string
  onPress: (emoji: string) => void
}) {
  return (
    <Pressable
      accessibilityRole='button'
      accessibilityLabel={emoji}
      onPress={() => onPress(emoji)}
      style={styles.cell}
    >
      <Text style={styles.emoji} allowFontScaling={false}>
        {emoji}
      </Text>
    </Pressable>
  )
}

const emojiKey = (emoji: string) => emoji

const rowLayout = (_: unknown, index: number) => ({
  length: CELL,
  offset: CELL * index,
  index,
})

const styles = StyleSheet.create({
  panel: { flex: 1, gap: Spacing.sm },
  categories: { paddingHorizontal: Spacing.lg },
  grid: { paddingHorizontal: Spacing.lg, paddingBottom: Spacing.md },
  cell: {
    width: CELL,
    height: CELL,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emoji: { fontSize: 28 },
})
