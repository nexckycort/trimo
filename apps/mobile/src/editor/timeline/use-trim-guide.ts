import * as Haptics from 'expo-haptics'
import { type SharedValue, useSharedValue } from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'
import { pxToUs, SNAP_PX } from './geometry'

const guideTick = () => {
  void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)
}

export const useTrimGuide = (pxPerSecond: SharedValue<number>) => {
  const snapped = useSharedValue(false)

  const begin = () => {
    'worklet'
    snapped.set(false)
  }

  const snap = (deltaUs: number, guideDeltaUs: number) => {
    'worklet'
    const isSnapped =
      Math.abs(deltaUs - guideDeltaUs) <= pxToUs(SNAP_PX, pxPerSecond.get())
    if (isSnapped && !snapped.get()) scheduleOnRN(guideTick)
    snapped.set(isSnapped)
    return isSnapped ? Math.round(guideDeltaUs) : deltaUs
  }

  return { begin, snap }
}
