import {
  editLinkedTexts,
  MAX_TEXT_ANIMATION_US,
  MIN_TEXT_ANIMATION_US,
  setTextAnimation,
  type TextAnimationKind,
  type TextAnimationPhase,
  textAnimationWindows,
  type TextOverlay,
  US_PER_SECOND,
} from '@trimo/core'
import { Spacing } from '@trimo/theme'
import * as Haptics from 'expo-haptics'
import { SymbolView } from 'expo-symbols'
import { useEffect, useRef } from 'react'
import { FlatList, StyleSheet, View } from 'react-native'
import { useSharedValue } from 'react-native-reanimated'
import { Button, ButtonIcon } from '@/components/ui/button'
import { Slider, SliderValue } from '@/components/ui/slider'
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  TabsTriggerText,
} from '@/components/ui/tabs'
import { strings } from '@/i18n/strings'
import { useColors } from '@/theme/use-theme'
import { FilterOption } from '../filters/filter-option'
import { useSelectedText, useTool } from '../tools/tool-context'

export function TextAnimationPanel() {
  const text = useSelectedText()
  if (!text) return null
  return <TextAnimationControls text={text} />
}

export function TextAnimationControls({ text }: { text: TextOverlay }) {
  return (
    <Tabs defaultValue='in'>
      <TabsList>
        <TabsTrigger value='in'>
          <TabsTriggerText>{strings.textStyle.animationIn}</TabsTriggerText>
        </TabsTrigger>
        <TabsTrigger value='out'>
          <TabsTriggerText>{strings.textStyle.animationOut}</TabsTriggerText>
        </TabsTrigger>
      </TabsList>
      <TabsContent value='in'>
        <AnimationControls text={text} phase='in' />
      </TabsContent>
      <TabsContent value='out'>
        <AnimationControls text={text} phase='out' />
      </TabsContent>
    </Tabs>
  )
}

function AnimationControls({
  text,
  phase,
}: {
  text: TextOverlay
  phase: TextAnimationPhase
}) {
  const colors = useColors()
  const { edit } = useTool()
  const preview = usePreviewAnimation()
  const animation = phase === 'in' ? text.animIn : text.animOut
  const durationS = animation.durationUs / US_PER_SECOND
  const seconds = useSharedValue(durationS)
  const inactive = animation.kind === 'none'

  useEffect(() => {
    seconds.set(durationS)
  }, [durationS, seconds])

  const choose = (kind: TextAnimationKind) => {
    void Haptics.selectionAsync()
    edit((project) =>
      editLinkedTexts(project, text.id, (next, id) =>
        setTextAnimation(next, id, phase, { kind })
      )
    )
  }

  return (
    <View style={styles.body}>
      <FlatList
        horizontal
        data={KINDS}
        extraData={animation.kind}
        keyExtractor={kindKey}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.options}
        renderItem={({ item }) => (
          <FilterOption
            label={strings.textStyle.kinds[item]}
            selected={animation.kind === item}
            onPress={() => choose(item)}
          >
            <SymbolView
              name={KIND_SYMBOLS[item]}
              size={18}
              tintColor={colors.foreground}
            />
          </FilterOption>
        )}
      />
      <View style={styles.row}>
        <View style={styles.slider}>
          <Slider
            value={durationS}
            min={MIN_TEXT_ANIMATION_US / US_PER_SECOND}
            max={MAX_TEXT_ANIMATION_US / US_PER_SECOND}
            step={0.1}
            liveValue={seconds}
            disabled={inactive}
            accessibilityLabel={strings.textStyle.duration}
            accessibilityValueText={formatSeconds(durationS)}
            onValueCommit={(value) =>
              edit((project) =>
                editLinkedTexts(project, text.id, (next, id) =>
                  setTextAnimation(next, id, phase, {
                    durationUs: value * US_PER_SECOND,
                  })
                )
              )
            }
          />
        </View>
        <SliderValue value={seconds} format={formatSeconds} />
        <Button
          variant='outline'
          size='icon'
          disabled={inactive}
          accessibilityLabel={strings.textStyle.preview}
          onPress={() => void preview(text, phase)}
        >
          <ButtonIcon name={PLAY} />
        </Button>
      </View>
    </View>
  )
}

const PREVIEW_LEAD_US = 300_000

const usePreviewAnimation = () => {
  const { play, pause, playheadUs } = useTool()
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)

  useEffect(() => () => clearTimeout(timer.current), [])

  return async (text: TextOverlay, phase: TextAnimationPhase) => {
    const windows = textAnimationWindows(text)
    const fromUs =
      phase === 'in'
        ? text.startUs
        : Math.max(text.startUs, text.endUs - windows.outUs - PREVIEW_LEAD_US)
    const toUs =
      phase === 'in'
        ? Math.min(text.endUs, text.startUs + windows.inUs + PREVIEW_LEAD_US)
        : text.endUs
    clearTimeout(timer.current)
    await pause()
    playheadUs.set(fromUs)
    await play()
    timer.current = setTimeout(
      () => {
        if (Math.abs(playheadUs.get() - toUs) < PREVIEW_LEAD_US) void pause()
      },
      (toUs - fromUs) / 1000
    )
  }
}

const formatSeconds = (value: number) => {
  'worklet'
  return `${value.toFixed(1)} s`
}

const KINDS: readonly TextAnimationKind[] = [
  'none',
  'fade',
  'slideUp',
  'slideDown',
  'pop',
  'typewriter',
  'bounce',
]

const kindKey = (kind: TextAnimationKind) => kind

const KIND_SYMBOLS = {
  none: { ios: 'circle.slash', android: 'block', web: 'block' },
  fade: {
    ios: 'circle.lefthalf.filled',
    android: 'gradient',
    web: 'gradient',
  },
  slideUp: { ios: 'arrow.up', android: 'arrow_upward', web: 'arrow_upward' },
  slideDown: {
    ios: 'arrow.down',
    android: 'arrow_downward',
    web: 'arrow_downward',
  },
  pop: {
    ios: 'arrow.up.left.and.arrow.down.right',
    android: 'open_in_full',
    web: 'open_in_full',
  },
  typewriter: { ios: 'keyboard', android: 'keyboard', web: 'keyboard' },
  bounce: {
    ios: 'basketball',
    android: 'sports_basketball',
    web: 'sports_basketball',
  },
} as const

const PLAY = {
  ios: 'play.fill',
  android: 'play_arrow',
  web: 'play_arrow',
} as const

const styles = StyleSheet.create({
  body: { gap: Spacing.sm, paddingTop: Spacing.sm, paddingBottom: Spacing.md },
  options: { gap: Spacing.xs, paddingHorizontal: Spacing.lg },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    paddingHorizontal: Spacing.lg,
  },
  slider: { flex: 1 },
})
