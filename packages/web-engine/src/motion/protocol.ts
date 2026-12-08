export type MotionRequest = { source: Blob }

export type MotionEvent =
  | { progress: number }
  | { track: string }
  | { error: string }
