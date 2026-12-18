import { Spacing } from '@trimo/theme'
import * as Haptics from 'expo-haptics'
import { memo, type ReactElement } from 'react'
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native'
import { strings } from '@/i18n/strings'
import { createStyles } from '@/theme/use-theme'
import { toggleWord, useTranscript } from './transcript-store'
import { seconds } from './transcript-words'

type Word = { text: string; startUs: number; timed: boolean }

export function TranscriptWords({
  rows,
  words,
  suggestions,
  header,
  footer,
}: {
  rows: number[][]
  words: readonly Word[]
  suggestions: ReadonlySet<number>
  header: ReactElement
  footer: ReactElement | null
}) {
  const styles = useStyles()
  return (
    <FlatList
      data={rows}
      keyExtractor={rowKey}
      contentContainerStyle={styles.body}
      ListHeaderComponent={header}
      ListFooterComponent={footer ?? undefined}
      renderItem={({ item }) => (
        <WordRow indices={item} words={words} suggestions={suggestions} />
      )}
    />
  )
}

const rowKey = (row: number[]) => String(row[0])

const WordRow = memo(function WordRow({
  indices,
  words,
  suggestions,
}: {
  indices: number[]
  words: readonly Word[]
  suggestions: ReadonlySet<number>
}) {
  const styles = useStyles()
  return (
    <View style={styles.row}>
      {indices.map((index) => (
        <WordChip
          key={index}
          index={index}
          text={words[index]!.text}
          startUs={words[index]!.startUs}
          timed={words[index]!.timed}
          suggested={suggestions.has(index)}
        />
      ))}
    </View>
  )
})

const WordChip = memo(function WordChip({
  index,
  text,
  startUs,
  timed,
  suggested,
}: {
  index: number
  text: string
  startUs: number
  timed: boolean
  suggested: boolean
}) {
  const styles = useStyles()
  const picked = useTranscript((state) => state.picked.has(index))
  const untimed = !timed
  return (
    <Pressable
      testID={`transcript-word-${index}`}
      accessibilityRole='button'
      accessibilityLabel={strings.transcript.word(
        text,
        `${seconds(startUs)} s`
      )}
      accessibilityHint={
        untimed
          ? strings.transcript.untimed
          : suggested
            ? strings.transcript.suggestion
            : undefined
      }
      accessibilityState={{ selected: picked, disabled: untimed }}
      disabled={untimed}
      onPress={() => {
        void Haptics.selectionAsync()
        toggleWord(index, false)
      }}
      onLongPress={() => {
        void Haptics.selectionAsync()
        toggleWord(index, true)
      }}
      style={[
        styles.chip,
        suggested && !picked && styles.suggested,
        picked && styles.picked,
        untimed && styles.untimed,
      ]}
    >
      <Text
        maxFontSizeMultiplier={1.5}
        style={[styles.text, picked && styles.pickedText]}
      >
        {text}
      </Text>
    </Pressable>
  )
})

const useStyles = createStyles((colors) => ({
  body: {
    gap: Spacing.sm,
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing.md,
  },
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.xs,
    marginBottom: Spacing.xs,
  },
  chip: {
    minHeight: 44,
    minWidth: 44,
    justifyContent: 'center',
    paddingHorizontal: Spacing.md,
    borderRadius: 10,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  suggested: { borderStyle: 'dashed', borderColor: colors.primary },
  picked: { backgroundColor: colors.primary, borderColor: colors.primary },
  untimed: { opacity: 0.4 },
  text: { color: colors.foreground, fontSize: 15 },
  pickedText: { color: colors.primaryForeground },
}))
