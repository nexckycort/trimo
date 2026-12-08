import type { PreviewActivity } from '../activity.ts'

export type MotionRequest = { source: Blob } | { previews: PreviewActivity[] }

export type MotionEvent =
  | { progress: number }
  | { track: string }
  | { error: string }
