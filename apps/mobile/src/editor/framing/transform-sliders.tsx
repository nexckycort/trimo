import {
  type Clip,
  layoutClips,
  MAX_OVERLAY_SCALE,
  MIN_OVERLAY_SCALE,
  type Project,
  setClipTransformAt,
} from '@trimo/core'
import { Spacing } from '@trimo/theme'
import { Text, View } from 'react-native'
import {
  type SharedValue,
  useAnimatedReaction,
  useSharedValue,
} from 'react-native-reanimated'
import { Slider, SliderValue } from '@/components/ui/slider'
import { formatPercent } from '@/components/ui/slider-math'
import { strings } from '@/i18n/strings'
import { createStyles } from '@/theme/use-theme'
import { useEditor } from '../editor-store'
import { transformAt } from '../timeline/keyframes'
import { useTool } from '../tools/tool-context'
import { useLiveEdit } from '../tools/use-live-edit'
import { formatDegrees } from '../transform-geometry'

const formatOffset = (value: number) => {
  'worklet'
  const percent = Math.round((value - 0.5) * 100)
  return percent > 0 ? `+${percent}` : `${percent}`
}

const ROWS = [
  {
    key: 'x',
    label: strings.framing.positionX,
    range: { min: 0, max: 1, step: 0.001, detent: 0.5, origin: 0.5 },
    nudge: 0.01,
    format: formatOffset,
  },
  {
    key: 'y',
    label: strings.framing.positionY,
    range: { min: 0, max: 1, step: 0.001, detent: 0.5, origin: 0.5 },
    nudge: 0.01,
    format: formatOffset,
  },
  {
    key: 'scale',
    label: strings.framing.zoom,
    range: {
      min: MIN_OVERLAY_SCALE,
      max: MAX_OVERLAY_SCALE,
      step: 0.01,
      detent: 1,
      origin: 1,
    },
    nudge: 0.01,
    format: formatPercent,
  },
  {
    key: 'rotation',
    label: strings.framing.rotation,
    range: { min: -180, max: 180, step: 1, detent: 0, origin: 0 },
    nudge: 1,
    format: formatDegrees,
  },
] as const

export function TransformSliders({ clip }: { clip: Clip }) {
  const { playheadUs } = useTool()
  const startUs = useEditor(
    (state) =>
      layoutClips(state.history.present.clips).find(
        (candidate) => candidate.id === clip.id
      )?.startUs ?? 0
  )
  const placed = { ...clip, startUs }
  const shown = transformAt(placed, playheadUs.get())
  return (
    <View>
      {ROWS.map((row) => (
        <TransformRow
          key={row.key}
          row={row}
          value={shown[row.key]}
          valueAt={(timeUs) => {
            'worklet'
            return transformAt(placed, timeUs)[row.key]
          }}
          playheadUs={playheadUs}
          change={(current, value) =>
            setClipTransformAt(current, clip.id, playheadUs.get(), {
              [row.key]: value,
            })
          }
        />
      ))}
    </View>
  )
}

function TransformRow({
  row,
  value,
  valueAt,
  playheadUs,
  change,
}: {
  row: (typeof ROWS)[number]
  value: number
  valueAt: (timeUs: number) => number
  playheadUs: SharedValue<number>
  change: (project: Project, value: number) => Project
}) {
  const styles = useStyles()
  const liveEdit = useLiveEdit(change)
  const live = useSharedValue(value)

  // oxlint-disable-next-line react-doctor/rn-animation-reaction-as-derived -- the slider writes this value while dragging
  useAnimatedReaction(
    () => valueAt(playheadUs.get()),
    (next) => live.set(next),
    [valueAt]
  )

  return (
    <View style={styles.row}>
      <Text style={styles.label} numberOfLines={1} maxFontSizeMultiplier={1.5}>
        {row.label}
      </Text>
      <Slider
        value={value}
        {...row.range}
        nudge={row.nudge}
        liveValue={live}
        accessibilityLabel={row.label}
        accessibilityValueText={row.format(value)}
        {...liveEdit}
      />
      <SliderValue value={live} format={row.format} />
    </View>
  )
}

const useStyles = createStyles((colors) => ({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    minHeight: 44,
    paddingHorizontal: Spacing.lg,
  },
  label: { width: 88, color: colors.foreground, fontSize: 14 },
}))
