import type { EngineTimeline } from '@trimo/core'

export type TimelineVersion = EngineTimeline['schemaVersion']
export type PreviewUris = Readonly<Record<string, Blob | string>>
export type MediaRef = Blob | string
export type KeyedMedia = { key: string; media: MediaRef }
export type FrameEvent = {
  requestId: number
  clipIndex: number
  sourceTimeUs: number | null
  renderMs: number
  submittedAtMs: number
}

export type Command =
  | { type: 'init'; canvas: OffscreenCanvas; clock: SharedArrayBuffer }
  | {
      type: 'timeline'
      timeline: EngineTimeline
      previewUris: PreviewUris
      requestId: number
    }
  | { type: 'seek'; timeUs: number; requestId: number }
  | { type: 'play' | 'pause' | 'dispose' }
  | { type: 'frames'; enabled: boolean }

export type WorkerEvent =
  | { type: 'frame'; frame: FrameEvent }
  | { type: 'error'; message: string }
