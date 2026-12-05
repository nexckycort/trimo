import {
  DEFAULT_TRANSITION_US,
  MIN_TRANSITION_US,
  maxTransitionUs,
  setTransition,
  setTransitionForAll,
  TRANSITION_KINDS,
  type TransitionKind,
  US_PER_SECOND,
} from '@trimo/core'
import * as Haptics from 'expo-haptics'
import { SymbolView } from 'expo-symbols'
import { useEffect } from 'react'
import { FlatList, Text, View } from 'react-native'
import {
  cancelAnimation,
  Easing,
  type SharedValue,
  useDerivedValue,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated'
import { Button, ButtonText } from '@/components/ui/button'
import { Slider, SliderValue } from '@/components/ui/slider'
import { Spacing } from '@/constants/theme'
import { strings } from '@/i18n/strings'
import { createStyles, useColors } from '@/theme/use-theme'
import { FilterOption } from '../filters/filter-option'
import { useTool, useToolState } from '../tools/tool-context'
import { previewProgress } from './preview-math'
import { TransitionPreview } from './transition-preview'

const LOOP_MS = 1_800
const DETENT_S = DEFAULT_TRANSITION_US / US_PER_SECOND

export function TransitionPanel() {
  const styles = useStyles()
  const cut = useToolState((state) => {
    const clips = state.project.clips
    const index = clips.findIndex((clip) => clip.id === state.selection?.id)
    const clip = clips[index]
    return { clip, maxUs: clip ? maxTransitionUs(clip, clips[index + 1]) : 0 }
  })
  const { edit } = useTool()
  const progress = usePreviewProgress()
  const clip = cut.clip
  const transition = clip?.transition ?? null
  const durationS =
    (transition?.durationUs ?? DEFAULT_TRANSITION_US) / US_PER_SECOND
  const seconds = useSharedValue(durationS)

  useEffect(() => {
    seconds.set(durationS)
  }, [durationS, seconds])

  if (!clip) return null
  if (cut.maxUs < MIN_TRANSITION_US)
    return (
      <View style={styles.body}>
        <Text style={styles.message}>{strings.transitions.tooShort}</Text>
      </View>
    )
  const maxS = Math.floor((cut.maxUs / US_PER_SECOND) * 10) / 10
  const choose = (kind: TransitionKind | null) => {
    void Haptics.selectionAsync()
    edit((project) =>
      setTransition(
        project,
        clip.id,
        kind && {
          kind,
          durationUs: transition?.durationUs ?? DEFAULT_TRANSITION_US,
        }
      )
    )
  }

  return (
    <View style={styles.body}>
      <FlatList
        horizontal
        data={OPTIONS}
        extraData={transition?.kind}
        keyExtractor={optionKey}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.options}
        accessibilityLabel={strings.transitions.kinds}
        renderItem={({ item }) => (
          <FilterOption
            label={
              item === null
                ? strings.transitions.none
                : strings.transitions.names[item]
            }
            selected={(transition?.kind ?? null) === item}
            onPress={() => choose(item)}
          >
            <OptionPreview kind={item} progress={progress} />
          </FilterOption>
        )}
      />
      <View style={styles.row}>
        <View style={styles.slider}>
          <Slider
            value={Math.min(durationS, maxS)}
            min={MIN_TRANSITION_US / US_PER_SECOND}
            max={maxS}
            step={0.1}
            detent={DETENT_S <= maxS ? DETENT_S : undefined}
            liveValue={seconds}
            disabled={!transition}
            accessibilityLabel={strings.transitions.duration}
            accessibilityValueText={formatSeconds(durationS)}
            onValueCommit={(value) => {
              if (transition)
                edit((project) =>
                  setTransition(project, clip.id, {
                    kind: transition.kind,
                    durationUs: Math.round(value * US_PER_SECOND),
                  })
                )
            }}
          />
        </View>
        <SliderValue value={seconds} format={formatSeconds} />
        <Button
          variant='outline'
          size='sm'
          onPress={() =>
            edit((project) => setTransitionForAll(project, transition))
          }
        >
          <ButtonText>{strings.transitions.applyToAll}</ButtonText>
        </Button>
      </View>
    </View>
  )
}

function OptionPreview({
  kind,
  progress,
}: {
  kind: TransitionKind | null
  progress: SharedValue<number>
}) {
  const colors = useColors()
  if (kind === null)
    return (
      <SymbolView
        name={NONE_SYMBOL}
        size={18}
        tintColor={colors.mutedForeground}
      />
    )
  return <TransitionPreview kind={kind} progress={progress} />
}

const usePreviewProgress = () => {
  const loop = useSharedValue(0)
  useEffect(() => {
    loop.set(
      withRepeat(
        withTiming(1, { duration: LOOP_MS, easing: Easing.linear }),
        -1
      )
    )
    return () => cancelAnimation(loop)
  }, [loop])
  return useDerivedValue(() => previewProgress(loop.get()))
}

const formatSeconds = (value: number) => {
  'worklet'
  return `${value.toFixed(1)} s`
}

const OPTIONS: readonly (TransitionKind | null)[] = [null, ...TRANSITION_KINDS]

const optionKey = (kind: TransitionKind | null) => kind ?? 'none'

const NONE_SYMBOL = {
  ios: 'circle.slash',
  android: 'block',
  web: 'block',
} as const

const useStyles = createStyles((colors) => ({
  body: { gap: Spacing.md, paddingBottom: Spacing.md },
  options: { paddingHorizontal: Spacing.sm },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.lg,
  },
  slider: { flex: 1 },
  message: {
    color: colors.mutedForeground,
    fontSize: 13,
    paddingHorizontal: Spacing.lg,
  },
}))
