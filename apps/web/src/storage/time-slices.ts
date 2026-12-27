import type { KeepGoing } from '@trimo/core'

const SLICE_MS = 8

export const timeSlices = (): KeepGoing => {
  const slice = { endsAt: performance.now() + SLICE_MS }
  return async () => {
    if (performance.now() < slice.endsAt || !('yield' in scheduler)) return true
    await scheduler.yield()
    slice.endsAt = performance.now() + SLICE_MS
    return true
  }
}
