import type { VisualizerStyle } from '../visualizer/style.ts'
import type { MediaRange } from './plan.ts'

export type MediaJobRequest = Omit<MediaRange, 'assetId'> & {
  source: Blob
  kind: 'image' | 'video'
  output: FileSystemFileHandle
  cached?: File
  style?: VisualizerStyle
}

export type MediaSize = { width: number; height: number }

export type MediaJobEvent =
  | { progress: number }
  | { size: MediaSize }
  | { error: string }

export type MediaJobCommand = MediaJobRequest | { abort: true }
