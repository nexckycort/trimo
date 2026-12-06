import { usePinchGesture } from 'react-native-gesture-handler'
import { type SharedValue, useSharedValue } from 'react-native-reanimated'
import {
  clamp,
  DEFAULT_PX_PER_SECOND,
  fitPxPerSecond,
  MAX_PX_PER_SECOND,
} from './geometry'
import { useOncePerFrame } from './use-once-per-frame'

export const useTimelineZoom = (pxPerSecond: SharedValue<number>) => ({
  pxPerSecond,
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
  const scale = useSharedValue(1)
  const frame = useOncePerFrame(() => {
    'worklet'
    const next = clamp(
      start.get() * scale.get(),
      fitPxPerSecond(size.get().width, durationUs),
      MAX_PX_PER_SECOND
    )
    if (next !== pxPerSecond.get()) pxPerSecond.set(next)
  })
  return usePinchGesture({
    onActivate: () => {
      start.set(pxPerSecond.get())
      zooming.set(true)
    },
    onFinalize: () => {
      frame.flush()
      zooming.set(false)
    },
    onUpdate: (event) => {
      scale.set(event.scale)
      frame.request()
    },
  })
}
