export const RECORDING_RATE = 48_000
export const RECORDING_BLOCK_FRAMES = 2_400

export type CaptureCommand =
  | { type: 'connect'; port: MessagePort }
  | { type: 'start' }
  | { type: 'stop' }

export type CapturedPcm =
  | { type: 'pcm'; pcm: Float32Array; frames: number }
  | { type: 'end' }

export type EncoderCommand =
  | { type: 'start'; port: MessagePort; filename: string }
  | { type: 'cancel' }

export type EncoderEvent =
  | { type: 'ready' }
  | { type: 'saved'; durationUs: number }
  | { type: 'cancelled' }
  | { type: 'failed' }
