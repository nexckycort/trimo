import { Canvas, Path, Skia } from '@shopify/react-native-skia'
import { useEffect } from 'react'
import { StyleSheet } from 'react-native'
import {
  Easing,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated'
import { useColors } from '@/theme/use-theme'

const SIZE = 48
const STROKE = 5
const STEP_MS = 250

export function ProgressRing({ percent }: { percent: number }) {
  const colors = useColors()
  const reduceMotion = useReducedMotion()
  const end = useSharedValue(percent / 100)

  useEffect(() => {
    end.set(
      reduceMotion
        ? percent / 100
        : withTiming(percent / 100, {
            duration: STEP_MS,
            easing: Easing.linear,
          })
    )
  }, [end, percent, reduceMotion])

  return (
    <Canvas style={styles.ring}>
      <Path
        path={RING}
        // oxlint-disable-next-line react/style-prop-object -- Skia's paint style is a string
        style='stroke'
        strokeWidth={STROKE}
        color={colors.border}
      />
      <Path
        path={RING}
        // oxlint-disable-next-line react/style-prop-object -- Skia's paint style is a string
        style='stroke'
        strokeWidth={STROKE}
        strokeCap='round'
        color={colors.tint}
        end={end}
      />
    </Canvas>
  )
}

const RING = Skia.PathBuilder.Make()
  .addArc(
    Skia.XYWHRect(STROKE / 2, STROKE / 2, SIZE - STROKE, SIZE - STROKE),
    -90,
    359.9
  )
  .build()

const styles = StyleSheet.create({
  ring: { width: SIZE, height: SIZE },
})
