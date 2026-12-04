import {
  type Background,
  CANVAS_RATIOS,
  type CanvasRatio,
  canvasRatioOf,
  setBackground,
  setCanvasRatio,
} from '@trimo/core'
import * as Haptics from 'expo-haptics'
import { SymbolView } from 'expo-symbols'
import { useEffect } from 'react'
import { FlatList, StyleSheet, View } from 'react-native'
import { useSharedValue } from 'react-native-reanimated'
import { SwatchRow } from '@/brand/swatch-row'
import { Slider, SliderValue } from '@/components/ui/slider'
import { formatPercent } from '@/components/ui/slider-math'
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  TabsTriggerText,
} from '@/components/ui/tabs'
import { Colors, Spacing } from '@/constants/theme'
import { strings } from '@/i18n/strings'
import { FilterOption } from '../filters/filter-option'
import { useTool, useToolState } from '../tools/tool-context'

export function CanvasPanel() {
  return (
    <Tabs defaultValue='ratio'>
      <TabsList>
        <TabsTrigger value='ratio'>
          <TabsTriggerText>{strings.canvas.ratio}</TabsTriggerText>
        </TabsTrigger>
        <TabsTrigger value='background'>
          <TabsTriggerText>{strings.canvas.background}</TabsTriggerText>
        </TabsTrigger>
      </TabsList>
      <TabsContent value='ratio'>
        <RatioPicker />
      </TabsContent>
      <TabsContent value='background'>
        <BackgroundPicker />
      </TabsContent>
    </Tabs>
  )
}

function RatioPicker() {
  const selected = useToolState((state) => canvasRatioOf(state.project))
  const { edit } = useTool()
  const choose = (ratio: CanvasRatio) => {
    void Haptics.selectionAsync()
    edit((project) => setCanvasRatio(project, ratio))
  }
  return (
    <FlatList
      horizontal
      data={CANVAS_RATIOS}
      extraData={selected}
      keyExtractor={ratioKey}
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.options}
      renderItem={({ item: ratio }) => (
        <FilterOption
          label={ratio === 'original' ? strings.canvas.original : ratio}
          selected={selected === ratio}
          onPress={() => choose(ratio)}
        >
          {ratio === 'original' ? (
            <SymbolView
              name={{ ios: 'photo', android: 'image', web: 'image' }}
              size={18}
              tintColor={Colors.textSecondary}
            />
          ) : (
            <View style={[styles.shape, shapes[ratio]]} />
          )}
        </FilterOption>
      )}
    />
  )
}

function BackgroundPicker() {
  const background = useToolState((state) => state.project.background)
  const { edit } = useTool()
  const blurAmount = background.kind === 'blur' ? background.amount : 0.5
  const level = useSharedValue(blurAmount)

  useEffect(() => {
    level.set(blurAmount)
  }, [level, blurAmount])

  const choose = (next: Background) => {
    void Haptics.selectionAsync()
    edit((project) => setBackground(project, next))
  }
  return (
    <View>
      <View style={styles.brand}>
        <SwatchRow
          value={background.kind === 'color' ? background.color : null}
          onChange={(color) => choose({ kind: 'color', color })}
        />
      </View>
      <FlatList
        horizontal
        data={BACKGROUND_OPTIONS}
        extraData={background}
        keyExtractor={optionKey}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.options}
        renderItem={({ item: option }) =>
          option.name === 'blur' ? (
            <FilterOption
              label={strings.canvas.blur}
              selected={background.kind === 'blur'}
              onPress={() => choose({ kind: 'blur', amount: blurAmount })}
            >
              <SymbolView
                name={{
                  ios: 'drop.halffull',
                  android: 'blur_on',
                  web: 'blur_on',
                }}
                size={18}
                tintColor={Colors.textSecondary}
              />
            </FilterOption>
          ) : (
            <FilterOption
              label={strings.canvas.colors[option.name]}
              selected={
                background.kind === 'color' &&
                background.color.toLowerCase() === option.color
              }
              onPress={() => choose({ kind: 'color', color: option.color })}
            >
              <View style={fills[option.name]} />
            </FilterOption>
          )
        }
      />
      {background.kind === 'blur' ? (
        <View style={styles.row}>
          <Slider
            value={blurAmount}
            liveValue={level}
            accessibilityLabel={strings.canvas.blurStrength}
            accessibilityValueText={`${Math.round(blurAmount * 100)}%`}
            onValueCommit={(amount) => choose({ kind: 'blur', amount })}
          />
          <SliderValue value={level} format={formatPercent} />
        </View>
      ) : null}
    </View>
  )
}

const BACKGROUND_OPTIONS = [
  { name: 'blur' },
  { name: 'black', color: '#000000' },
  { name: 'white', color: '#ffffff' },
  { name: 'gray', color: '#808080' },
  { name: 'blue', color: Colors.primary.toLowerCase() },
  { name: 'pink', color: Colors.keyframe.toLowerCase() },
] as const

const fill = (backgroundColor: string) => ({
  ...StyleSheet.absoluteFill,
  backgroundColor,
})

const fills = StyleSheet.create({
  black: fill('#000000'),
  white: fill('#ffffff'),
  gray: fill('#808080'),
  blue: fill(Colors.primary),
  pink: fill(Colors.keyframe),
})

const ratioKey = (ratio: CanvasRatio) => ratio

const optionKey = (option: (typeof BACKGROUND_OPTIONS)[number]) => option.name

const shape = (width: number, height: number) => {
  const scale = 22 / Math.max(width, height)
  return { width: width * scale, height: height * scale }
}

const shapes = StyleSheet.create({
  '9:16': shape(9, 16),
  '16:9': shape(16, 9),
  '1:1': shape(1, 1),
  '4:5': shape(4, 5),
  '3:4': shape(3, 4),
})

const styles = StyleSheet.create({
  options: { paddingHorizontal: Spacing.sm, paddingVertical: Spacing.sm },
  brand: { paddingHorizontal: Spacing.lg, paddingTop: Spacing.sm },
  shape: {
    borderWidth: 2,
    borderColor: Colors.text,
    borderRadius: 3,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing.md,
  },
})
