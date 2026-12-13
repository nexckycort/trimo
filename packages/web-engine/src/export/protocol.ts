import type {
  EngineTimeline,
  ExportOptions,
  LoudnessMeasurement,
} from '@trimo/core'
import type { ExportRange } from './range.ts'

export type ExportSources = Readonly<Record<string, Blob | string>>

export type ExportLoudness = {
  gainDb: number
  before: LoudnessMeasurement
  after: LoudnessMeasurement
}

export type ExportFormat = {
  container: 'mp4' | 'm4a' | 'wav' | 'gif'
  audioCodec?: 'aac' | 'opus'
  videoEncoder?: HardwareAcceleration
  loudness?: ExportLoudness
}

export type ExportJob = {
  type: 'export'
  id: string
  timeline: EngineTimeline
  sources: ExportSources
  options: ExportOptions
  platformCodecsOnly?: boolean
  range?: ExportRange
}

export type ExportEvent =
  | { type: 'progress'; value: number }
  | { type: 'success'; file: File; format: ExportFormat }
  | { type: 'error'; message: string }
