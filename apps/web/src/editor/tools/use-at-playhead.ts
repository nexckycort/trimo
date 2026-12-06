import { useSyncExternalStore } from 'react'
import { playheadUs } from '../transport'

export const useAtPlayhead = <T extends string | number | boolean | null>(
  read: (timeUs: number) => T
) => useSyncExternalStore(subscribeFrames, () => read(playheadUs()))

const listeners = new Set<() => void>()
const frame = { id: 0 }

const tick = () => {
  listeners.forEach((listener) => listener())
  frame.id = requestAnimationFrame(tick)
}

const subscribeFrames = (listener: () => void) => {
  listeners.add(listener)
  if (listeners.size === 1) frame.id = requestAnimationFrame(tick)
  return () => {
    listeners.delete(listener)
    if (listeners.size === 0) cancelAnimationFrame(frame.id)
  }
}
