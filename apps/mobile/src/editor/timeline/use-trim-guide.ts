import { type SharedValue, useSharedValue } from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'
import { pxToUs, SNAP_PX } from './geometry'
import { lightTick } from './light-tick'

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
    if (isSnapped && !snapped.get()) scheduleOnRN(lightTick)
    snapped.set(isSnapped)
    return isSnapped ? Math.round(guideDeltaUs) : deltaUs
  }

  return { begin, snap }
}
