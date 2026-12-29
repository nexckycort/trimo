import type { PlacedClip } from '@trimo/core'
import { type SharedValue, useSharedValue } from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'
import {
  clipEdgeNearUs,
  type EdgeSnap,
  edgeSnapState,
  pxToUs,
  SNAP_PX,
} from './geometry'
import { lightTick } from './light-tick'

export const useEdgeSnap = (
  drawnClips: SharedValue<PlacedClip[]>,
  pxPerSecond: SharedValue<number>
) => {
  const state = useSharedValue<EdgeSnap>('free')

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
    state.set(edgeSnapState(timeUs, edgeNear(timeUs)))
  }

  const snap = (timeUs: number) => {
    'worklet'
    const edgeUs = edgeNear(timeUs)
    const previous = state.get()
    const next = edgeSnapState(previous, edgeUs)
    if (next !== previous) {
      state.set(next)
      if (next === 'snapped') scheduleOnRN(lightTick)
    }
    return next === 'snapped' && edgeUs !== null ? edgeUs : timeUs
  }

  return { begin, snap }
}
