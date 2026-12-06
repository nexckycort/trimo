import type { MediaRange } from './plan.ts'

export type MediaJobRequest = MediaRange & {
  source: Blob
  kind: 'image' | 'video'
  output: FileSystemFileHandle
  cached?: File
}

export type MediaSize = { width: number; height: number }

export type MediaJobEvent =
  | { progress: number }
  | { size: MediaSize }
  | { error: string }

export type MediaJobCommand = MediaJobRequest | { abort: true }
