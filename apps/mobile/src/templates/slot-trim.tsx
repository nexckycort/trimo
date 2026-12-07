import { setSlotStart, slotStartRange } from '@trimo/core'
import { Spacing } from '@trimo/theme'
import { useEffect } from 'react'
import { Text, View } from 'react-native'
import { useSharedValue } from 'react-native-reanimated'
import { Slider, SliderValue } from '@/components/ui/slider'
import { useEditor } from '@/editor/editor-store'
import { useTool } from '@/editor/tools/tool-context'
import { strings } from '@/i18n/strings'
import { createStyles } from '@/theme/use-theme'

export function SlotTrim({
  clipId,
  startUs,
}: {
  clipId: string
  startUs: number
}) {
  const styles = useStyles()
  const { edit, seek } = useTool()
  const inUs = useEditor(
    (state) => slotStartRange(state.history.present, clipId)?.inUs ?? 0
  )
  const maxInUs = useEditor(
    (state) => slotStartRange(state.history.present, clipId)?.maxInUs ?? 0
  )
  const live = useSharedValue(inUs / 1_000_000)

  useEffect(() => {
    live.set(inUs / 1_000_000)
  }, [live, inUs])

  if (maxInUs === 0)
    return <Text style={styles.note}>{strings.templates.trimPhoto}</Text>
  return (
    <View style={styles.row}>
      <Text style={styles.label}>{strings.templates.trimTitle}</Text>
      <View style={styles.slider}>
        <Slider
          value={inUs / 1_000_000}
          max={maxInUs / 1_000_000}
          step={0.1}
          liveValue={live}
          accessibilityLabel={strings.templates.trimTitle}
          onValueCommit={(seconds) => {
            edit((current) =>
              setSlotStart(current, clipId, Math.round(seconds * 1_000_000))
            )
            seek(startUs)
          }}
        />
        <SliderValue value={live} format={formatSeconds} />
      </View>
    </View>
  )
}

const formatSeconds = (seconds: number) => {
  'worklet'
  return `${seconds.toFixed(1)}s`
}

const useStyles = createStyles((colors) => ({
  row: { gap: Spacing.xs, paddingHorizontal: Spacing.lg },
  label: { color: colors.mutedForeground, fontSize: 13 },
  slider: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  note: {
    color: colors.mutedForeground,
    fontSize: 13,
    textAlign: 'center',
    paddingHorizontal: Spacing.lg,
  },
}))
