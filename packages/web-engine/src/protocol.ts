import type { EngineTimeline } from '@trimo/core'

export type TimelineVersion = EngineTimeline['schemaVersion']
export type MediaRef = Blob | string
export type PreviewSource = MediaRef | { original: MediaRef; proxy?: MediaRef }
export type PreviewSources = Readonly<Record<string, PreviewSource>>
export type KeyedMedia = { key: string; media: MediaRef }
export type ResolvedSources = Readonly<Record<string, KeyedMedia>>

export type FrameEvent = {
  requestId: number
  timeUs: number
  clipIndex: number
  sourceTimeUs: number | null
  renderMs: number
  submittedAtMs: number
}

export type EngineStats = {
  streams: number
  frames: number
  frameBytes: number
  imageBytes: number
  textBytes: number
  canvasBytes: number
}

export type Command =
  | {
      type: 'init'
      canvas: OffscreenCanvas
      clock: SharedArrayBuffer
      transport: SharedArrayBuffer
      decodePriority: SharedArrayBuffer
      rate: number
    }
  | {
      type: 'timeline'
      timeline: EngineTimeline
      sources: ResolvedSources
      requestId: number
    }
  | { type: 'seek'; timeUs: number; requestId: number; hold: number }
  | { type: 'play'; hold: number }
  | { type: 'pause' | 'dispose' }
  | { type: 'frames'; enabled: boolean }
  | { type: 'resize'; width: number; height: number }
  | { type: 'stats'; id: number }

export type WorkerEvent =
  | { type: 'frame'; frame: FrameEvent }
  | { type: 'error'; message: string }
  | { type: 'fonts'; missing: readonly string[] }
  | { type: 'stats'; id: number; stats: EngineStats }
  | { type: 'disposed' }
