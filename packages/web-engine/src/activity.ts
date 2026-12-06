import { PLAYING } from '@trimo/web-audio/transport'

const SEEK_SETTLE_MS = 500

export type PreviewActivity = {
  transport: Int32Array
  seekedAt: Float64Array
}

export const createSeekClock = () =>
  new Float64Array(new SharedArrayBuffer(Float64Array.BYTES_PER_ELEMENT))

export const epochMs = () => performance.timeOrigin + performance.now()

export const previewBusy = (
  activities: readonly PreviewActivity[],
  nowMs: number
) =>
  activities.some(
    (activity) =>
      Atomics.load(activity.transport, PLAYING) !== 0 ||
      nowMs - activity.seekedAt[0]! < SEEK_SETTLE_MS
  )
