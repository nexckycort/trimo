import {
  chooseTextAnimation,
  editLinkedTexts,
  isRevealing,
  MAX_TEXT_LOOP_SPEED,
  maxTextAnimationUs,
  MIN_TEXT_ANIMATION_US,
  MIN_TEXT_LOOP_SPEED,
  type Project,
  setTextAnimation,
  setTextLoop,
  type TextAnimation,
  type TextAnimationPhase,
  type TextAnimationUnit,
  textLoopOf,
  type TextOverlay,
  US_PER_SECOND,
} from '@trimo/core'
import { Spacing } from '@trimo/theme'
import * as Haptics from 'expo-haptics'
import { useEffect } from 'react'
import { ScrollView, StyleSheet, View } from 'react-native'
import { useSharedValue } from 'react-native-reanimated'
import { Button, ButtonIcon } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Slider, SliderValue } from '@/components/ui/slider'
import { Switch } from '@/components/ui/switch'
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  TabsTriggerText,
} from '@/components/ui/tabs'
import {
  ToggleGroup,
  ToggleGroupItem,
  ToggleGroupItemText,
} from '@/components/ui/toggle-group'
import { strings } from '@/i18n/strings'
import { useSelectedText, useTool } from '../tools/tool-context'
import { AnimationKinds } from './animation-kinds'
import { IN_KINDS, kindLabel, LOOP_KINDS, OUT_KINDS } from './animation-labels'
import { loopSample, phaseSample } from './animation-samples'
import { useShowAnimatedText } from './engine-text-store'
import { type AnimationTab, usePreviewAnimation } from './use-preview-animation'

export function TextAnimationPanel() {
  const text = useSelectedText()
  if (!text) return null
  return <TextAnimationControls text={text} />
}

const TABS = [
  { id: 'in', label: strings.textStyle.animationIn },
  { id: 'out', label: strings.textStyle.animationOut },
  { id: 'loop', label: strings.textStyle.animationLoop },
] as const

export function TextAnimationControls({ text }: { text: TextOverlay }) {
  useShowAnimatedText()
  return (
    <Tabs defaultValue='in'>
      <TabsList>
        {TABS.map((tab) => (
          <TabsTrigger key={tab.id} value={tab.id}>
            <TabsTriggerText>{tab.label}</TabsTriggerText>
          </TabsTrigger>
        ))}
      </TabsList>
      <TabsContent value='in'>
        <PhaseControls text={text} phase='in' />
      </TabsContent>
      <TabsContent value='out'>
        <PhaseControls text={text} phase='out' />
      </TabsContent>
      <TabsContent value='loop'>
        <LoopControls text={text} />
      </TabsContent>
    </Tabs>
  )
}

const useEditAnimation = (text: TextOverlay, tab: AnimationTab) => {
  const { edit } = useTool()
  const preview = usePreviewAnimation(text.id)
  return {
    preview: () => preview(tab),
    change: (change: (project: Project, id: string) => Project) => {
      edit((project) => editLinkedTexts(project, text.id, change))
      preview(tab)
    },
  }
}

function PhaseControls({
  text,
  phase,
}: {
  text: TextOverlay
  phase: TextAnimationPhase
}) {
  const { change, preview } = useEditAnimation(text, phase)
  const animation = phase === 'in' ? text.animIn : text.animOut
  const patch = (next: Partial<TextAnimation>) =>
    change((project, id) => setTextAnimation(project, id, phase, next))
  return (
    <ScrollView contentContainerStyle={styles.body}>
      <AnimationKinds
        key={phase}
        testID={`text-animation-${phase}`}
        kinds={phase === 'in' ? IN_KINDS : OUT_KINDS}
        selected={animation.kind}
        font={text.font}
        labelOf={(kind) => kindLabel(phase, kind)}
        sampleOf={(kind) => phaseSample(phase, kind)}
        onChoose={(kind) =>
          change((project, id) => chooseTextAnimation(project, id, phase, kind))
        }
      />
      <AmountRow
        key={String(isRevealing(animation.kind))}
        label={strings.textStyle.duration}
        value={animation.durationUs / US_PER_SECOND}
        min={MIN_TEXT_ANIMATION_US / US_PER_SECOND}
        max={maxTextAnimationUs(animation.kind) / US_PER_SECOND}
        format={formatSeconds}
        disabled={animation.kind === 'none'}
        onCommit={(value) => patch({ durationUs: value * US_PER_SECOND })}
        onPreview={preview}
      />
      {animation.kind === 'typewriter' ? (
        <TypingRow animation={animation} onChange={patch} />
      ) : null}
    </ScrollView>
  )
}

function LoopControls({ text }: { text: TextOverlay }) {
  const { change, preview } = useEditAnimation(text, 'loop')
  const loop = textLoopOf(text)
  return (
    <ScrollView contentContainerStyle={styles.body}>
      <AnimationKinds
        testID='text-animation-loop'
        kinds={LOOP_KINDS}
        selected={loop.kind}
        font={text.font}
        labelOf={(kind) => strings.textStyle.loopKinds[kind]}
        sampleOf={loopSample}
        onChoose={(kind) =>
          change((project, id) => setTextLoop(project, id, { kind }))
        }
      />
      <AmountRow
        label={strings.textStyle.speed}
        value={loop.speed}
        min={MIN_TEXT_LOOP_SPEED}
        max={MAX_TEXT_LOOP_SPEED}
        format={formatSpeed}
        disabled={loop.kind === 'none'}
        onCommit={(speed) =>
          change((project, id) => setTextLoop(project, id, { speed }))
        }
        onPreview={preview}
      />
    </ScrollView>
  )
}

function TypingRow({
  animation,
  onChange,
}: {
  animation: TextAnimation
  onChange: (patch: Partial<TextAnimation>) => void
}) {
  return (
    <View style={styles.row}>
      <ToggleGroup
        type='single'
        value={animation.unit ?? 'letter'}
        accessibilityLabel={strings.textStyle.unit}
        onValueChange={(value) => {
          const unit = UNITS.find((option) => option === value)
          if (unit) onChange({ unit })
        }}
      >
        {UNITS.map((unit) => (
          <ToggleGroupItem
            key={unit}
            value={unit}
            accessibilityLabel={strings.textStyle.units[unit]}
          >
            <ToggleGroupItemText>
              {strings.textStyle.units[unit]}
            </ToggleGroupItemText>
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      <View style={styles.cursor}>
        <Label>{strings.textStyle.cursor}</Label>
      </View>
      <Switch
        checked={animation.cursor ?? false}
        accessibilityLabel={strings.textStyle.cursor}
        onCheckedChange={(cursor) => onChange({ cursor })}
      />
    </View>
  )
}

function AmountRow({
  label,
  value,
  min,
  max,
  format,
  disabled,
  onCommit,
  onPreview,
}: {
  label: string
  value: number
  min: number
  max: number
  format: (value: number) => string
  disabled: boolean
  onCommit: (value: number) => void
  onPreview: () => void
}) {
  const live = useSharedValue(value)

  useEffect(() => {
    live.set(value)
  }, [value, live])

  return (
    <View style={styles.row}>
      <Label>{label}</Label>
      <View style={styles.slider}>
        <Slider
          value={value}
          min={min}
          max={max}
          step={0.05}
          liveValue={live}
          disabled={disabled}
          accessibilityLabel={label}
          accessibilityValueText={format(value)}
          onValueCommit={onCommit}
        />
      </View>
      <SliderValue value={live} format={format} />
      <Button
        variant='outline'
        size='icon'
        disabled={disabled}
        accessibilityLabel={strings.textStyle.preview}
        onPress={() => {
          void Haptics.selectionAsync()
          onPreview()
        }}
      >
        <ButtonIcon name={PLAY} />
      </Button>
    </View>
  )
}

const UNITS: readonly TextAnimationUnit[] = ['letter', 'word']

const formatSeconds = (value: number) => {
  'worklet'
  return `${value.toFixed(1)} s`
}

const formatSpeed = (value: number) => {
  'worklet'
  return `${value.toFixed(2)}×`
}

const PLAY = {
  ios: 'play.fill',
  android: 'play_arrow',
  web: 'play_arrow',
} as const

const styles = StyleSheet.create({
  body: { gap: Spacing.xs, paddingTop: Spacing.sm, paddingBottom: Spacing.md },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    paddingHorizontal: Spacing.lg,
  },
  slider: { flex: 1 },
  cursor: { flex: 1, alignItems: 'flex-end' },
})
