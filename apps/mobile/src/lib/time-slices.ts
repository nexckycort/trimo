import type { KeepGoing } from '@trimo/core'

const SLICE_MS = 8

export const timeSlices = (active = () => true): KeepGoing => {
  const slice = { endsAt: performance.now() + SLICE_MS }
  return async () => {
    if (performance.now() < slice.endsAt) return active()
    await new Promise((resolve) => setTimeout(resolve, 0))
    slice.endsAt = performance.now() + SLICE_MS
    return active()
  }
}

export const mapInSlices = async <T, R>(
  items: readonly T[],
  map: (item: T) => R,
  keepGoing: KeepGoing
) => {
  const mapped: R[] = []
  for (const item of items) {
    // oxlint-disable-next-line eslint/no-await-in-loop, react-doctor/async-await-in-loop -- each item may give the thread back
    if (!(await keepGoing())) return null
    mapped.push(map(item))
  }
  return mapped
}
