import type { AnimatedText, TextAnimationKind, TextLoopKind } from '@trimo/core'
import { Spacing } from '@trimo/theme'
import * as Haptics from 'expo-haptics'
import { SymbolView } from 'expo-symbols'
import { FlatList, StyleSheet } from 'react-native'
import { useColors } from '@/theme/use-theme'
import { FilterOption } from '../filters/filter-option'
import { AnimationSample, useSampleClock } from './animation-sample'

export function AnimationKinds<Kind extends TextAnimationKind | TextLoopKind>({
  testID,
  kinds,
  selected,
  font,
  labelOf,
  sampleOf,
  onChoose,
}: {
  testID: string
  kinds: readonly Kind[]
  selected: Kind
  font: string
  labelOf: (kind: Kind) => string
  sampleOf: (kind: Kind) => AnimatedText
  onChoose: (kind: Kind) => void
}) {
  const colors = useColors()
  const clock = useSampleClock()
  return (
    <FlatList
      horizontal
      data={kinds}
      extraData={`${selected}:${font}`}
      keyExtractor={kindKey}
      initialNumToRender={7}
      windowSize={3}
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.options}
      renderItem={({ item }) => (
        <FilterOption
          label={labelOf(item)}
          selected={selected === item}
          testID={`${testID}-${item}`}
          onPress={() => {
            void Haptics.selectionAsync()
            onChoose(item)
          }}
        >
          {item === 'none' ? (
            <SymbolView name={NONE} size={18} tintColor={colors.foreground} />
          ) : (
            <AnimationSample
              kind={item}
              sample={sampleOf(item)}
              clock={clock}
              font={font}
            />
          )}
        </FilterOption>
      )}
    />
  )
}

const kindKey = (kind: string) => kind

const NONE = { ios: 'circle.slash', android: 'block', web: 'block' } as const

const styles = StyleSheet.create({
  options: { gap: Spacing.xs, paddingHorizontal: Spacing.lg },
})
