import {
  type Clip,
  type ClipAnimationKind,
  type ClipAnimationPhase,
  clipAnimationWindows,
  DEFAULT_CLIP_ANIMATION_US,
  layoutClips,
  MAX_CLIP_ANIMATION_US,
  MIN_CLIP_ANIMATION_US,
  setClipAnimation,
  US_PER_SECOND,
} from '@trimo/core'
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
import { Spacing } from '@/constants/theme'
import { strings } from '@/i18n/strings'
import { useColors } from '@/theme/use-theme'
import { useEditor } from '../editor-store'
import { FilterOption } from '../filters/filter-option'
import { useSelectedClip, useTool } from '../tools/tool-context'

type Option = ClipAnimationKind | 'none'

export function ClipAnimationPanel() {
  const clip = useSelectedClip()
  if (!clip) return null
  return (
    <Tabs defaultValue='in'>
      <TabsList>
        <TabsTrigger value='in'>
          <TabsTriggerText>{strings.clipAnimation.in}</TabsTriggerText>
        </TabsTrigger>
        <TabsTrigger value='out'>
          <TabsTriggerText>{strings.clipAnimation.out}</TabsTriggerText>
        </TabsTrigger>
      </TabsList>
      <TabsContent value='in'>
        <AnimationControls clip={clip} phase='in' />
      </TabsContent>
      <TabsContent value='out'>
        <AnimationControls clip={clip} phase='out' />
      </TabsContent>
    </Tabs>
  )
}

function AnimationControls({
  clip,
  phase,
}: {
  clip: Clip
  phase: ClipAnimationPhase
}) {
  const colors = useColors()
  const { edit } = useTool()
  const preview = usePreviewAnimation()
  const animation = (phase === 'in' ? clip.animIn : clip.animOut) ?? null
  const durationS =
    (animation?.durationUs ?? DEFAULT_CLIP_ANIMATION_US) / US_PER_SECOND
  const seconds = useSharedValue(durationS)

  useEffect(() => {
    seconds.set(durationS)
  }, [durationS, seconds])

  const choose = (kind: Option) => {
    void Haptics.selectionAsync()
    edit((project) =>
      setClipAnimation(
        project,
        clip.id,
        phase,
        kind === 'none' ? null : { kind, durationUs: durationS * US_PER_SECOND }
      )
    )
  }

  return (
    <View style={styles.body}>
      <FlatList
        horizontal
        data={OPTIONS}
        extraData={animation?.kind}
        keyExtractor={optionKey}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.options}
        renderItem={({ item }) => (
          <FilterOption
            label={strings.clipAnimation.kinds[item]}
            selected={(animation?.kind ?? 'none') === item}
            onPress={() => choose(item)}
          >
            <SymbolView
              name={OPTION_SYMBOLS[item]}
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
            min={MIN_CLIP_ANIMATION_US / US_PER_SECOND}
            max={MAX_CLIP_ANIMATION_US / US_PER_SECOND}
            step={0.1}
            liveValue={seconds}
            disabled={!animation}
            accessibilityLabel={strings.clipAnimation.duration}
            accessibilityValueText={formatSeconds(durationS)}
            onValueCommit={(value) => {
              if (!animation) return
              edit((project) =>
                setClipAnimation(project, clip.id, phase, {
                  kind: animation.kind,
                  durationUs: value * US_PER_SECOND,
                })
              )
            }}
          />
        </View>
        <SliderValue value={seconds} format={formatSeconds} />
        <Button
          variant='outline'
          size='icon'
          disabled={!animation}
          accessibilityLabel={strings.clipAnimation.preview}
          onPress={() => void preview(clip.id, phase)}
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

  return async (clipId: string, phase: ClipAnimationPhase) => {
    const clip = layoutClips(useEditor.getState().history.present.clips).find(
      (candidate) => candidate.id === clipId
    )
    if (!clip) return
    const windows = clipAnimationWindows(clip, clip.endUs - clip.startUs)
    const fromUs =
      phase === 'in'
        ? clip.startUs
        : Math.max(clip.startUs, clip.endUs - windows.outUs - PREVIEW_LEAD_US)
    const toUs =
      phase === 'in'
        ? Math.min(clip.endUs, clip.startUs + windows.inUs + PREVIEW_LEAD_US)
        : clip.endUs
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

const OPTIONS: readonly Option[] = [
  'none',
  'fade',
  'zoomIn',
  'zoomOut',
  'slideLeft',
  'slideRight',
  'slideUp',
  'slideDown',
  'spin',
]

const optionKey = (option: Option) => option

const OPTION_SYMBOLS = {
  none: { ios: 'circle.slash', android: 'block', web: 'block' },
  fade: {
    ios: 'circle.lefthalf.filled',
    android: 'gradient',
    web: 'gradient',
  },
  zoomIn: { ios: 'plus.magnifyingglass', android: 'zoom_in', web: 'zoom_in' },
  zoomOut: {
    ios: 'minus.magnifyingglass',
    android: 'zoom_out',
    web: 'zoom_out',
  },
  slideLeft: { ios: 'arrow.left', android: 'arrow_back', web: 'arrow_back' },
  slideRight: {
    ios: 'arrow.right',
    android: 'arrow_forward',
    web: 'arrow_forward',
  },
  slideUp: { ios: 'arrow.up', android: 'arrow_upward', web: 'arrow_upward' },
  slideDown: {
    ios: 'arrow.down',
    android: 'arrow_downward',
    web: 'arrow_downward',
  },
  spin: {
    ios: 'arrow.clockwise',
    android: 'rotate_right',
    web: 'rotate_right',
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
