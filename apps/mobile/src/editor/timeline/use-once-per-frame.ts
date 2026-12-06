import { useSharedValue } from 'react-native-reanimated'

export const useOncePerFrame = (apply: () => void) => {
  const pending = useSharedValue(false)

  const flush = () => {
    'worklet'
    if (!pending.get()) return
    pending.set(false)
    apply()
  }

  const request = () => {
    'worklet'
    if (pending.get()) return
    pending.set(true)
    requestAnimationFrame(flush)
  }

  const cancel = () => {
    'worklet'
    pending.set(false)
  }

  return { request, flush, cancel }
}
