import type { Waveform } from '@trimo/web-engine'

const STEPS_US = [
  100_000, 250_000, 500_000, 1_000_000, 2_000_000, 5_000_000, 10_000_000,
  30_000_000, 60_000_000, 300_000_000,
]
const MAX_BITMAPS = 600
const MAX_PENDING = 48
const MAX_PENDING_PER_ASSET = 12

export const thumbnailStepUs = (tileSourceUs: number) =>
  STEPS_US.find((stepUs) => stepUs >= tileSourceUs) ?? STEPS_US.at(-1)!

type AssetThumbnails = {
  times: number[]
  bitmaps: ImageBitmap[]
  pending: Set<number>
  failed: Set<number>
}

export type MediaCache = ReturnType<typeof createMediaCache>

export const createMediaCache = () => {
  const thumbnails = new Map<string, AssetThumbnails>()
  const order: { assetId: string; sourceUs: number }[] = []
  const requests: { assetId: string; sourceUs: number }[] = []
  const waveforms = new Map<string, Waveform | null>()
  const waveformPending = new Set<string>()
  const waveformRequests: string[] = []
  const state = { pending: 0, starved: false }

  const assetThumbnails = (assetId: string) => {
    const known = thumbnails.get(assetId)
    if (known) return known
    const created = {
      times: [],
      bitmaps: [],
      pending: new Set<number>(),
      failed: new Set<number>(),
    }
    thumbnails.set(assetId, created)
    return created
  }

  const request = (
    assetId: string,
    entry: AssetThumbnails,
    sourceUs: number
  ) => {
    if (entry.pending.has(sourceUs) || entry.failed.has(sourceUs)) return
    if (state.pending >= MAX_PENDING) return
    if (entry.pending.size >= MAX_PENDING_PER_ASSET) return
    if (requests.length >= MAX_PENDING / 2) {
      state.starved = true
      return
    }
    entry.pending.add(sourceUs)
    state.pending++
    requests.push({ assetId, sourceUs })
  }

  const evictOldest = () => {
    const oldest = order.shift()
    if (!oldest) return
    const entry = thumbnails.get(oldest.assetId)
    if (!entry) return
    const at = lowerBound(entry.times, oldest.sourceUs)
    if (entry.times[at] !== oldest.sourceUs) return
    entry.bitmaps[at]!.close()
    entry.times.splice(at, 1)
    entry.bitmaps.splice(at, 1)
  }

  return {
    state,
    retry: (assetId: string) => {
      thumbnails.get(assetId)?.failed.clear()
      if (waveforms.get(assetId) === null) waveforms.delete(assetId)
    },
    thumbnail: (assetId: string, sourceUs: number, stepUs: number) => {
      const keyUs = Math.max(0, Math.floor(sourceUs / stepUs) * stepUs)
      const entry = assetThumbnails(assetId)
      const at = lowerBound(entry.times, keyUs)
      if (entry.times[at] !== keyUs) request(assetId, entry, keyUs)
      const after = entry.bitmaps[at]
      const before = entry.bitmaps[at - 1]
      if (!before) return after ?? null
      if (!after) return before
      return keyUs - entry.times[at - 1]! <= entry.times[at]! - keyUs
        ? before
        : after
    },
    addThumbnail: (
      assetId: string,
      sourceUs: number,
      bitmap: ImageBitmap | null
    ) => {
      const entry = assetThumbnails(assetId)
      if (entry.pending.delete(sourceUs)) state.pending--
      if (!bitmap) {
        entry.failed.add(sourceUs)
        return
      }
      const at = lowerBound(entry.times, sourceUs)
      if (entry.times[at] === sourceUs) {
        bitmap.close()
        return
      }
      entry.times.splice(at, 0, sourceUs)
      entry.bitmaps.splice(at, 0, bitmap)
      order.push({ assetId, sourceUs })
      while (order.length > MAX_BITMAPS) evictOldest()
    },
    takeThumbnailRequests: () => {
      state.starved = false
      return requests.length === 0 ? null : requests.splice(0, requests.length)
    },
    waveform: (assetId: string) => {
      if (waveformPending.has(assetId)) return null
      const known = waveforms.get(assetId)
      if (known !== undefined) return known
      waveformPending.add(assetId)
      waveformRequests.push(assetId)
      return null
    },
    addWaveform: (assetId: string, waveform: Waveform | null) => {
      waveformPending.delete(assetId)
      waveforms.set(assetId, waveform)
    },
    takeWaveformRequests: () =>
      waveformRequests.length === 0
        ? null
        : waveformRequests.splice(0, waveformRequests.length),
  }
}

const lowerBound = (values: readonly number[], target: number) => {
  let low = 0
  let high = values.length
  while (low < high) {
    const middle = (low + high) >>> 1
    if (values[middle]! < target) low = middle + 1
    else high = middle
  }
  return low
}
