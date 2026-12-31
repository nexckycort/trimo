import {
  cancelAnimation,
  useAnimatedReaction,
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
  withDecay,
} from 'react-native-reanimated'
import { clamp } from './geometry'

export const useLaneScroll = (height: number) => {
  const viewport = useSharedValue(0)
  const offset = useSharedValue(0)
  const startX = useSharedValue(0)
  const startY = useSharedValue(0)
  const start = useSharedValue(0)
  const scrolling = useSharedValue(false)
  const limit = useDerivedValue(() =>
    viewport.get() > 0 ? Math.max(0, height - viewport.get()) : 0
  )

  useAnimatedReaction(
    () => limit.get(),
    (max) => {
      cancelAnimation(offset)
      offset.set(clamp(offset.get(), 0, max))
    }
  )

  const content = useAnimatedStyle(() => ({
    transform: [{ translateY: -offset.get() }],
  }))
  const indicator = useAnimatedStyle(() => ({
    opacity: limit.get() > 0 ? 1 : 0,
    height: viewport.get() ** 2 / height,
    transform: [{ translateY: (offset.get() * viewport.get()) / height }],
  }))

  const begin = (x: number, y: number) => {
    'worklet'
    cancelAnimation(offset)
    startX.set(x)
    startY.set(y)
    scrolling.set(false)
  }

  const activate = (x: number, y: number) => {
    'worklet'
    if (
      limit.get() <= 0 ||
      Math.abs(y - startY.get()) <= Math.abs(x - startX.get())
    )
      return false
    scrolling.set(true)
    start.set(offset.get() + startY.get())
    return true
  }

  const update = (y: number) => {
    'worklet'
    if (!scrolling.get()) return false
    offset.set(clamp(start.get() - y, 0, limit.get()))
    return true
  }

  const end = (velocity: number) => {
    'worklet'
    if (!scrolling.get()) return false
    scrolling.set(false)
    offset.set(withDecay({ velocity: -velocity, clamp: [0, limit.get()] }))
    return true
  }

  return {
    viewport: { size: viewport, content, indicator },
    scroll: { begin, activate, update, end },
  }
}
