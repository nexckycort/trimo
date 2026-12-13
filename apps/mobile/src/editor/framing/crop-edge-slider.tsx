import { type Crop, MIN_CROP_SPAN, setClipCrop } from '@trimo/core'
import { Spacing } from '@trimo/theme'
import { useEffect } from 'react'
import { Text, View } from 'react-native'
import { useSharedValue } from 'react-native-reanimated'
import { Slider, SliderValue } from '@/components/ui/slider'
import { formatPercent } from '@/components/ui/slider-math'
import { strings } from '@/i18n/strings'
import { createStyles } from '@/theme/use-theme'
import { useLiveEdit } from '../tools/use-live-edit'
import { type CropEdge, setCropEdge } from './framing-math'

export function CropEdgeSlider({
  clipId,
  crop,
  edge,
  aspect,
}: {
  clipId: string
  crop: Crop
  edge: CropEdge
  aspect: number | null
}) {
  const styles = useStyles()
  const label = strings.framing.cropEdges[edge]
  const live = useSharedValue(crop[edge])
  const liveEdit = useLiveEdit((project, value) =>
    setClipCrop(
      project,
      clipId,
      setCropEdge(
        project.clips.find((clip) => clip.id === clipId)?.crop ?? crop,
        edge,
        value,
        aspect
      )
    )
  )

  useEffect(() => {
    live.set(crop[edge])
  }, [live, crop, edge])

  return (
    <View style={styles.row}>
      <Text style={styles.label} numberOfLines={1} maxFontSizeMultiplier={1.5}>
        {label}
      </Text>
      <Slider
        value={crop[edge]}
        min={0}
        max={1 - MIN_CROP_SPAN}
        step={0.005}
        nudge={0.01}
        liveValue={live}
        accessibilityLabel={label}
        accessibilityValueText={formatPercent(crop[edge])}
        {...liveEdit}
      />
      <SliderValue value={live} format={formatPercent} />
    </View>
  )
}

const useStyles = createStyles((colors) => ({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    minHeight: 44,
  },
  label: { width: 96, color: colors.foreground, fontSize: 14 },
}))
