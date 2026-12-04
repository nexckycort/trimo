import type { PlacedClip } from '@trimo/core'
import * as Haptics from 'expo-haptics'
import { type SharedValue, useSharedValue } from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'
import { clipEdgeNearUs, pxToUs, SNAP_PX } from './geometry'

const edgeTick = () => {
  void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)
}

export const useEdgeSnap = (
  drawnClips: SharedValue<PlacedClip[]>,
  pxPerSecond: SharedValue<number>
) => {
  const snapped = useSharedValue(false)

  const edgeNear = (timeUs: number) => {
    'worklet'
    return clipEdgeNearUs(
      timeUs,
      drawnClips.get(),
      pxToUs(SNAP_PX, pxPerSecond.get())
    )
  }

  const begin = (timeUs: number) => {
    'worklet'
    snapped.set(edgeNear(timeUs) !== null)
  }

  const snap = (timeUs: number) => {
    'worklet'
    const edgeUs = edgeNear(timeUs)
    if (edgeUs !== null && !snapped.get()) scheduleOnRN(edgeTick)
    snapped.set(edgeUs !== null)
    return edgeUs ?? timeUs
  }

  return { begin, snap }
}
