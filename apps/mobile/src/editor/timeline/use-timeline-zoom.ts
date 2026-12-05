import { usePinchGesture } from 'react-native-gesture-handler'
import { type SharedValue, useSharedValue } from 'react-native-reanimated'
import {
  clamp,
  DEFAULT_PX_PER_SECOND,
  fitPxPerSecond,
  MAX_PX_PER_SECOND,
} from './geometry'

export const useTimelineZoom = () => ({
  pxPerSecond: useSharedValue(DEFAULT_PX_PER_SECOND),
  zooming: useSharedValue(false),
})

export type TimelineZoom = ReturnType<typeof useTimelineZoom>

export const useZoomGesture = (
  zoom: TimelineZoom,
  size: SharedValue<{ width: number; height: number }>,
  durationUs: number
) => {
  const pxPerSecond = zoom.pxPerSecond
  const zooming = zoom.zooming
  const start = useSharedValue(DEFAULT_PX_PER_SECOND)
  return usePinchGesture({
    onActivate: () => {
      start.set(pxPerSecond.get())
      zooming.set(true)
    },
    onFinalize: () => {
      zooming.set(false)
    },
    onUpdate: (event) => {
      const next = clamp(
        start.get() * event.scale,
        fitPxPerSecond(size.get().width, durationUs),
        MAX_PX_PER_SECOND
      )
      if (next !== pxPerSecond.get()) pxPerSecond.set(next)
    },
  })
}
