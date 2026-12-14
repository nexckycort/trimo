import { PLAYING } from '@trimo/web-audio/transport'

const SEEK_SETTLE_MS = 500
const DECODER_NEEDED = 0
const PREVIEW_VISIBLE = 1
const PROXY_PACKET_INTERVAL_MS = 125

export const proxyDecodeDelayMs = (lastDecodeAtMs: number, nowMs: number) =>
  Math.max(0, PROXY_PACKET_INTERVAL_MS - (nowMs - lastDecodeAtMs))

export type PreviewActivity = {
  transport: Int32Array
  seekedAt: Float64Array
  decodePriority: Int32Array
}

export const createSeekClock = () =>
  new Float64Array(new SharedArrayBuffer(Float64Array.BYTES_PER_ELEMENT))

export const setPreviewVisible = (priority: Int32Array, visible: boolean) =>
  Atomics.store(priority, PREVIEW_VISIBLE, Number(visible))

export const setDecoderNeeded = (priority: Int32Array, needed: boolean) =>
  Atomics.store(priority, DECODER_NEEDED, Number(needed))

export const createDecodePriority = (visible = true) => {
  const priority = new Int32Array(
    new SharedArrayBuffer(2 * Int32Array.BYTES_PER_ELEMENT)
  )
  setPreviewVisible(priority, visible)
  return priority
}

export const epochMs = () => performance.timeOrigin + performance.now()

const active = (activity: PreviewActivity, nowMs: number) =>
  Atomics.load(activity.transport, PLAYING) !== 0 ||
  nowMs - activity.seekedAt[0]! < SEEK_SETTLE_MS

export const previewBusy = (
  activities: readonly PreviewActivity[],
  nowMs: number
) => activities.some((activity) => active(activity, nowMs))

export const previewNeedsDecoder = (
  activities: readonly PreviewActivity[],
  nowMs: number
) =>
  activities.some(
    (activity) =>
      Atomics.load(activity.decodePriority, DECODER_NEEDED) !== 0 &&
      Atomics.load(activity.decodePriority, PREVIEW_VISIBLE) !== 0 &&
      active(activity, nowMs)
  )

export const videoNeedsPriority = (
  frame: { timestamp: number; duration: number | null } | undefined,
  sourceUs: number,
  decoderWeight: number
) =>
  decoderWeight > 1 ||
  !frame ||
  sourceUs - frame.timestamp > Math.max(50_000, frame.duration ?? 0)
