import type { EngineFilterSegment } from '@trimo/core'
import { composeColor, filterMatrix, IDENTITY } from './color.ts'

export const createFilterLane = () => {
  let filters: { startUs: number; endUs: number; matrix: Float32Array }[] = []
  let startUs = Infinity
  let endUs = -Infinity
  let active = false
  const matrix = IDENTITY.slice()
  const scratch = IDENTITY.slice()
  return {
    matrix,
    get active() {
      return active
    },
    configure(segments: readonly EngineFilterSegment[]) {
      filters = segments
        .filter(
          (segment) => segment.intensity > 0 && segment.startUs < segment.endUs
        )
        .map((segment) => ({
          startUs: segment.startUs,
          endUs: segment.endUs,
          matrix: filterMatrix(segment),
        }))
      startUs = Infinity
      endUs = -Infinity
      active = false
      return filters.length > 0
    },
    select(timeUs: number) {
      if (timeUs >= startUs && timeUs < endUs) return false
      startUs = -Infinity
      endUs = Infinity
      active = false
      for (const filter of filters) {
        if (timeUs >= filter.endUs) {
          startUs = Math.max(startUs, filter.endUs)
          continue
        }
        if (timeUs < filter.startUs) {
          endUs = Math.min(endUs, filter.startUs)
          continue
        }
        startUs = Math.max(startUs, filter.startUs)
        endUs = Math.min(endUs, filter.endUs)
        if (active) {
          composeColor(scratch, filter.matrix, matrix)
          matrix.set(scratch)
        } else {
          matrix.set(filter.matrix)
          active = true
        }
      }
      return true
    },
  }
}
