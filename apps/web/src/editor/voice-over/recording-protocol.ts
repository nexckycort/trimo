export const RECORDING_RATE = 48_000
export const RECORDING_BLOCK_FRAMES = 2_400

export type CaptureCommand =
  | { type: 'connect'; port: MessagePort }
  | { type: 'start' }
  | { type: 'stop' }

export type CapturedPcm =
  | { type: 'pcm'; pcm: Float32Array; frames: number }
  | { type: 'end' }

export type EncoderStart = { port: MessagePort; id: string }

export type EncoderEvent =
  | { type: 'path'; uri: string }
  | { type: 'ready' }
  | { type: 'saved'; durationUs: number }
  | { type: 'failed' }
