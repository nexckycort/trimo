import { TRANSCRIPT_LANGUAGES } from '@trimo/agent'
import type { CaptionSegment } from '@trimo/core'

export const WHISPER_MODEL = 'onnx-community/whisper-base_timestamped'

export type WhisperDevice = 'webgpu' | 'wasm'

export const WHISPER_DTYPES = {
  webgpu: { encoder_model: 'fp32', decoder_model_merged: 'q4' },
  wasm: { encoder_model: 'q8', decoder_model_merged: 'q8' },
} as const

export const WHISPER_DOWNLOAD_MB = { webgpu: 210, wasm: 80 }

export const CAPTION_LANGUAGES = TRANSCRIPT_LANGUAGES

export type CaptionLanguage = (typeof CAPTION_LANGUAGES)[number]

export type WhisperSource = {
  file: Blob
  inUs: number
  outUs: number
  offsetUs: number
}

export type WhisperRequest =
  | { type: 'check'; device: WhisperDevice }
  | { type: 'download'; device: WhisperDevice }
  | { type: 'remove'; device: WhisperDevice }
  | {
      type: 'transcribe'
      device: WhisperDevice
      language: CaptionLanguage
      sources: WhisperSource[]
      exactWordEnds?: boolean
    }

export type WhisperReply =
  | { type: 'progress'; progress: number }
  | { type: 'checked'; cached: boolean }
  | { type: 'downloaded' }
  | { type: 'removed' }
  | { type: 'transcribed'; segments: CaptionSegment[] }
  | { type: 'failed' }
  | { type: 'cancelled' }
