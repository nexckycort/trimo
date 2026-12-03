import type { Marker } from '@trimo/core'
import * as Haptics from 'expo-haptics'
import { useEffect } from 'react'
import { type SharedValue, useSharedValue } from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'
import {
  type LaneDragMode,
  pxToUs,
  SNAP_PX,
  snapDeltaUs,
} from '../timeline/geometry'

export type MarkerSnap = (
  deltaUs: number,
  mode: LaneDragMode,
  startUs: number,
  endUs: number
) => number

const snapTick = () => {
  void Haptics.selectionAsync()
}

export const useMarkerSnap = (
  markers: readonly Marker[],
  pxPerSecond: SharedValue<number>
) => {
  const markersUs = useSharedValue(markers.map((marker) => marker.timeUs))
  const snapped = useSharedValue(false)

  useEffect(() => {
    markersUs.set(markers.map((marker) => marker.timeUs))
  }, [markers, markersUs])

  const snap: MarkerSnap = (deltaUs, mode, startUs, endUs) => {
    'worklet'
    const nextUs = snapDeltaUs(
      deltaUs,
      mode,
      startUs,
      endUs,
      markersUs.get(),
      pxToUs(SNAP_PX, pxPerSecond.get())
    )
    const isSnapped = nextUs !== deltaUs
    if (isSnapped && !snapped.get()) scheduleOnRN(snapTick)
    snapped.set(isSnapped)
    return Math.round(nextUs)
  }

  return { markersUs, snap }
}
