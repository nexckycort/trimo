import { Canvas, Path } from '@shopify/react-native-skia'
import {
  EASINGS,
  type Easing,
  easeProgress,
  KEYFRAME_SNAP_US,
  setKeyframeEasing,
} from '@trimo/core'
import * as Haptics from 'expo-haptics'
import { useState } from 'react'
import { Text, View } from 'react-native'
import { useAnimatedReaction } from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'
import { Spacing } from '@/constants/theme'
import { strings } from '@/i18n/strings'
import { createStyles, useColors } from '@/theme/use-theme'
import { FilterOption } from '../filters/filter-option'
import { clipKeyframeNear } from '../timeline/keyframes'
import { useTool } from '../tools/tool-context'
import { useKeyframeSubject } from './use-keyframe-subject'

export function CurvePanel() {
  const styles = useStyles()
  const colors = useColors()
  const { edit, playheadUs } = useTool()
  const subject = useKeyframeSubject()
  const [keyUs, setKeyUs] = useState<number | null>(null)
  const item = subject?.item ?? null

  useAnimatedReaction(
    () =>
      item ? clipKeyframeNear(item, playheadUs.get(), KEYFRAME_SNAP_US) : null,
    (next, previous) => {
      if (next !== previous) scheduleOnRN(setKeyUs, next)
    },
    [item]
  )

  if (!subject) return null
  const keyframe =
    keyUs === null
      ? undefined
      : subject.item.keyframes.find(
          (candidate) => subject.item.startUs + candidate.offsetUs === keyUs
        )

  const choose = (easing: Easing) => {
    if (keyUs === null) return
    void Haptics.selectionAsync()
    edit((project) => setKeyframeEasing(project, subject.target, keyUs, easing))
  }

  return (
    <View style={styles.body}>
      <View style={[styles.options, !keyframe && styles.disabled]}>
        {EASINGS.map((easing) => (
          <FilterOption
            key={easing}
            label={strings.keyframes.curves[easing]}
            selected={keyframe?.easing === easing}
            disabled={!keyframe}
            onPress={() => choose(easing)}
          >
            <Canvas style={styles.curve}>
              <Path
                path={CURVES[easing]}
                // oxlint-disable-next-line react/style-prop-object -- Skia's paint style is a string
                style='stroke'
                strokeWidth={2}
                strokeCap='round'
                strokeJoin='round'
                color={colors.foreground}
              />
            </Canvas>
          </FilterOption>
        ))}
      </View>
      {keyframe ? null : (
        <Text style={styles.hint}>{strings.keyframes.curveHint}</Text>
      )}
    </View>
  )
}

const CURVE_SIZE = 24
const CURVE_INSET = 3
const CURVE_STEPS = 16

const curvePath = (easing: Easing) => {
  const span = CURVE_SIZE - CURVE_INSET * 2
  const point = (t: number, progress: number) =>
    `${CURVE_INSET + t * span} ${CURVE_INSET + (1 - progress) * span}`
  if (easing === 'hold') return `M${point(0, 0)}L${point(1, 0)}L${point(1, 1)}`
  return Array.from({ length: CURVE_STEPS + 1 }, (_, step) => {
    const t = step / CURVE_STEPS
    return `${step === 0 ? 'M' : 'L'}${point(t, easeProgress(easing, t))}`
  }).join('')
}

const CURVES = {
  hold: curvePath('hold'),
  linear: curvePath('linear'),
  easeIn: curvePath('easeIn'),
  easeOut: curvePath('easeOut'),
  easeInOut: curvePath('easeInOut'),
} satisfies Record<Easing, string>

const useStyles = createStyles((colors) => ({
  body: {
    gap: Spacing.sm,
    paddingTop: Spacing.sm,
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing.md,
  },
  options: { flexDirection: 'row', justifyContent: 'space-between' },
  disabled: { opacity: 0.4 },
  curve: { width: CURVE_SIZE, height: CURVE_SIZE },
  hint: { color: colors.mutedForeground, fontSize: 12, textAlign: 'center' },
}))
