import {
  type SpanStyle,
  spanStyleAt,
  styleTextRange,
  type TextOverlay,
  type WordRange,
  wordRanges,
} from '@trimo/core'
import { Spacing } from '@trimo/theme'
import * as Haptics from 'expo-haptics'
import { useState } from 'react'
import { FlatList, Pressable, ScrollView, Text, View } from 'react-native'
import { Button, ButtonIcon } from '@/components/ui/button'
import {
  ToggleGroup,
  ToggleGroupItem,
  ToggleGroupItemText,
} from '@/components/ui/toggle-group'
import { strings } from '@/i18n/strings'
import { createStyles } from '@/theme/use-theme'
import { FilterOption } from '../filters/filter-option'
import { FontText } from '../text/font-text'
import { type TextFont, useTextFonts, withFont } from '../text/fonts'
import { swatches, TEXT_COLORS } from '../text/text-colors'
import { useSelectedText, useTool } from '../tools/tool-context'

const SIZES = [
  { key: 'small', scale: 0.75 },
  { key: 'normal', scale: 1 },
  { key: 'large', scale: 1.5 },
  { key: 'huge', scale: 2 },
] as const

const SAME_FONT = { id: null, label: strings.words.sameFont }

export function WordsPanel() {
  const text = useSelectedText()
  if (!text) return null
  return <WordsEditor key={text.id} text={text} />
}

function WordsEditor({ text }: { text: TextOverlay }) {
  const styles = useStyles()
  const { edit } = useTool()
  const fonts = useTextFonts()
  const [picked, setPicked] = useState<ReadonlySet<number>>(() => new Set())
  const words = wordRanges(text.text)
  const chosen = words.filter((_, index) => picked.has(index))
  const current = sharedStyle(text, chosen)
  const size = SIZES.find((option) => option.scale === (current.sizeScale ?? 1))
  const apply = (style: SpanStyle) => {
    void Haptics.selectionAsync()
    const ranges =
      chosen.length > 0 ? chosen : [{ start: 0, end: text.text.length }]
    edit((project) =>
      ranges.reduce(
        (next, range) =>
          styleTextRange(next, text.id, range.start, range.end, style),
        style.font ? withFont(project, style.font) : project
      )
    )
  }
  const toggle = (index: number) => {
    void Haptics.selectionAsync()
    setPicked((previous) =>
      previous.has(index)
        ? new Set([...previous].filter((candidate) => candidate !== index))
        : new Set([...previous, index])
    )
  }
  const disabled = chosen.length === 0
  return (
    <ScrollView
      contentContainerStyle={styles.panel}
      keyboardShouldPersistTaps='handled'
    >
      <Text style={styles.hint} maxFontSizeMultiplier={1.5}>
        {strings.words.pick}
      </Text>
      <View style={styles.words}>
        {words.map((word, index) => (
          <WordChip
            key={word.start}
            word={word}
            text={text}
            selected={picked.has(index)}
            onPress={() => toggle(index)}
          />
        ))}
      </View>
      <View style={styles.row}>
        {TEXT_COLORS.map((color) => (
          <Pressable
            key={color.key}
            accessibilityRole='radio'
            accessibilityLabel={`${strings.words.color}: ${strings.text.colors[color.key]}`}
            accessibilityState={{
              checked: current.color === color.hex,
              disabled,
            }}
            disabled={disabled}
            hitSlop={8}
            onPress={() => apply({ color: color.hex })}
            style={[
              styles.swatch,
              swatches[color.key],
              current.color === color.hex ? styles.chosen : null,
              disabled ? styles.disabled : null,
            ]}
          />
        ))}
        <Button
          variant='ghost'
          size='icon'
          accessibilityLabel={strings.words.reset}
          onPress={() => apply({ font: null, color: null, sizeScale: null })}
        >
          <ButtonIcon name={RESET} />
        </Button>
      </View>
      <ToggleGroup
        type='single'
        value={disabled ? '' : (size?.key ?? '')}
        disabled={disabled}
        accessibilityLabel={strings.words.size}
        onValueChange={(key) => {
          const next = SIZES.find((option) => option.key === key)
          if (next) apply({ sizeScale: next.scale === 1 ? null : next.scale })
        }}
      >
        {SIZES.map((option) => (
          <ToggleGroupItem
            key={option.key}
            value={option.key}
            accessibilityLabel={strings.words.sizes[option.key].label}
          >
            <ToggleGroupItemText>
              {strings.words.sizes[option.key].short}
            </ToggleGroupItemText>
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      <FlatList
        horizontal
        data={[SAME_FONT, ...fonts]}
        extraData={`${current.font}-${disabled}`}
        keyExtractor={fontKey}
        showsHorizontalScrollIndicator={false}
        accessibilityLabel={strings.words.font}
        contentContainerStyle={styles.fonts}
        style={disabled ? styles.disabled : null}
        renderItem={({ item }) => (
          <FilterOption
            label={item.label}
            selected={!disabled && (current.font ?? null) === item.id}
            onPress={() => {
              if (!disabled) apply({ font: item.id })
            }}
          >
            <FontText
              font={item.id ?? text.font}
              style={styles.sample}
              allowFontScaling={false}
            >
              Aa
            </FontText>
          </FilterOption>
        )}
      />
    </ScrollView>
  )
}

function WordChip({
  word,
  text,
  selected,
  onPress,
}: {
  word: WordRange
  text: TextOverlay
  selected: boolean
  onPress: () => void
}) {
  const styles = useStyles()
  const style = spanStyleAt(text.spans ?? [], word.start, word.end)
  return (
    <Pressable
      accessibilityRole='checkbox'
      accessibilityState={{ checked: selected }}
      onPress={onPress}
      style={[styles.chip, selected ? styles.chipSelected : null]}
    >
      <FontText
        font={style.font ?? text.font}
        style={styles.chipText}
        maxFontSizeMultiplier={1.5}
      >
        {word.word}
      </FontText>
      <View
        style={[
          styles.chipColor,
          { backgroundColor: style.color ?? text.color },
        ]}
      />
    </Pressable>
  )
}

const sharedStyle = (text: TextOverlay, words: readonly WordRange[]) => {
  const found = words.map((word) =>
    spanStyleAt(text.spans ?? [], word.start, word.end)
  )
  const first = found[0] ?? {}
  return {
    font: found.every((style) => style.font === first.font)
      ? first.font
      : undefined,
    color: found.every((style) => style.color === first.color)
      ? first.color
      : undefined,
    sizeScale: found.every((style) => style.sizeScale === first.sizeScale)
      ? first.sizeScale
      : undefined,
  }
}

const fontKey = (font: TextFont | typeof SAME_FONT) => font.id ?? 'same'

const RESET = {
  ios: 'arrow.counterclockwise',
  android: 'format_clear',
  web: 'format_clear',
} as const

const useStyles = createStyles((colors) => ({
  panel: {
    gap: Spacing.sm,
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing.md,
  },
  hint: { color: colors.mutedForeground, fontSize: 13 },
  words: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.xs },
  chip: {
    minHeight: 44,
    paddingHorizontal: Spacing.md,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 2,
    borderRadius: 12,
    borderCurve: 'continuous',
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.muted,
  },
  chipSelected: { borderWidth: 2, borderColor: colors.tint },
  chipText: { color: colors.foreground, fontSize: 16 },
  chipColor: { width: 16, height: 3, borderRadius: 1.5 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 44,
  },
  swatch: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: colors.border,
  },
  chosen: { borderWidth: 3, borderColor: colors.tint },
  disabled: { opacity: 0.4 },
  fonts: { gap: Spacing.xs },
  sample: { color: colors.foreground, fontSize: 17 },
}))
