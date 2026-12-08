import {
  type SharedValue,
  useFrameCallback,
  useSharedValue,
} from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'
import { clamp, edgeScrollPx, pxToUs } from './geometry'

export const useEdgeAutoscroll = (input: {
  size: SharedValue<{ width: number; height: number }>
  pxPerSecond: SharedValue<number>
  playheadUs: SharedValue<number>
  trimViewUs: SharedValue<number | null>
}) => {
  const size = input.size
  const pxPerSecond = input.pxPerSecond
  const playheadUs = input.playheadUs
  const trimViewUs = input.trimViewUs
  const active = useSharedValue(false)
  const fingerX = useSharedValue(0)
  const translationX = useSharedValue(0)
  const scrolledUs = useSharedValue(0)
  const limit = useSharedValue(0)
  const endUs = useSharedValue(0)

  const frames = useFrameCallback((frame) => {
    if (!active.get()) return
    const stepPx = edgeScrollPx(
      fingerX.get(),
      size.get().width,
      frame.timeSincePreviousFrame ?? 0
    )
    if (stepPx === 0 || Math.sign(stepPx) === limit.get()) return
    const stepUs = pxToUs(stepPx, pxPerSecond.get())
    const trimUs = trimViewUs.get()
    if (trimUs !== null) {
      trimViewUs.set(trimUs + stepUs)
      scrolledUs.set(scrolledUs.get() + stepUs)
      return
    }
    const viewUs = playheadUs.get()
    const nextUs = clamp(viewUs + stepUs, 0, endUs.get())
    if (nextUs === viewUs) return
    playheadUs.set(nextUs)
    scrolledUs.set(scrolledUs.get() + nextUs - viewUs)
  }, false)

  const setRunning = (running: boolean) => frames.setActive(running)

  const begin = (x: number, scrollEndUs: number) => {
    'worklet'
    fingerX.set(x)
    endUs.set(scrollEndUs)
    translationX.set(0)
    scrolledUs.set(0)
    limit.set(0)
    active.set(true)
    scheduleOnRN(setRunning, true)
  }

  const track = (x: number, translation: number) => {
    'worklet'
    fingerX.set(x)
    translationX.set(translation)
  }

  const end = () => {
    'worklet'
    if (!active.get()) return
    active.set(false)
    scheduleOnRN(setRunning, false)
  }

  return { active, translationX, scrolledUs, limit, begin, track, end }
}
