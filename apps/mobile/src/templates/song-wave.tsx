import { Canvas, Path, Skia } from '@shopify/react-native-skia'
import type { Asset } from '@trimo/core'
import { memo, useEffect, useState } from 'react'
import { type LayoutChangeEvent, StyleSheet, View } from 'react-native'
import { BAR_STEP_PX, barHeight, barPeaks } from '@/editor/waveform/bars'
import { ensureWaveforms, useWaveforms } from '@/editor/waveform/waveform-store'
import { useColors } from '@/theme/use-theme'

const BAR_WIDTH = 2
const EDGE = 6
const MIN_HALF = 1

export const SongWave = memo(function SongWave({ asset }: { asset: Asset }) {
  const colors = useColors()
  const levels = useWaveforms((state) => state.levels[asset.id])
  const [size, setSize] = useState({ width: 0, height: 0 })

  useEffect(() => ensureWaveforms([asset]), [asset])

  const onLayout = (event: LayoutChangeEvent) =>
    setSize({
      width: event.nativeEvent.layout.width,
      height: event.nativeEvent.layout.height,
    })

  return (
    <View style={StyleSheet.absoluteFill} onLayout={onLayout}>
      {levels && size.width > 0 ? (
        <Canvas style={StyleSheet.absoluteFill}>
          <Path
            path={wavePath(levels, asset.durationUs, size)}
            // oxlint-disable-next-line react/style-prop-object -- Skia's paint style is a string
            style='stroke'
            strokeWidth={BAR_WIDTH}
            strokeCap='round'
            color={colors.foreground}
          />
        </Canvas>
      ) : null}
    </View>
  )
})

const wavePath = (
  levels: Uint8Array[],
  durationUs: number,
  size: { width: number; height: number }
) => {
  const { level, perBar } = barPeaks(
    levels.length,
    (size.width * 1_000_000) / durationUs
  )
  const peaks = levels[level] ?? new Uint8Array()
  const middle = size.height / 2
  const builder = Skia.PathBuilder.Make()
  Array.from({ length: Math.floor(size.width / BAR_STEP_PX) }).forEach(
    (_, bar) => {
      const x = (bar + 0.5) * BAR_STEP_PX
      const half = Math.max(
        MIN_HALF,
        barHeight(peaks, bar, perBar) * (middle - EDGE)
      )
      builder.moveTo(x, middle - half).lineTo(x, middle + half)
    }
  )
  return builder.build()
}
