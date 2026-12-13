import type { EngineTimeline, ExportOptions } from '@trimo/core'

export type ExportSources = Readonly<Record<string, Blob | string>>

export type ExportFormat = {
  container: 'mp4' | 'm4a'
  audioCodec: 'aac' | 'opus'
  videoEncoder?: HardwareAcceleration
}

export type ExportJob = {
  type: 'export'
  id: string
  timeline: EngineTimeline
  sources: ExportSources
  options: ExportOptions
  platformCodecsOnly?: boolean
}

export type ExportEvent =
  | { type: 'progress'; value: number }
  | { type: 'success'; file: File; format: ExportFormat }
  | { type: 'error'; message: string }
