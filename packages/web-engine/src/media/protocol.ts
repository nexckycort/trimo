export const THUMBNAIL_WIDTH = 160
export const PEAKS_PER_SECOND = 50

export type Waveform = { peaksPerSecond: number; peaks: Float32Array }

export type ThumbnailRequest = { assetId: string; sourceUs: number }

export type MediaRequest =
  | { type: 'thumbnails'; requests: ThumbnailRequest[] }
  | { type: 'waveforms'; assetIds: string[] }

export type MediaReply =
  | { type: 'sources-ready'; assetIds: string[] }
  | {
      type: 'thumbnail'
      assetId: string
      sourceUs: number
      bitmap: ImageBitmap | null
    }
  | { type: 'waveform'; assetId: string; waveform: Waveform | null }

export type MediaSource = {
  kind: 'video' | 'image' | 'audio'
  visual: Blob
  audio: Blob
}

export type MediaSources = Readonly<Record<string, MediaSource | null>>

export type MediaCommand =
  | { type: 'connect'; port: MessagePort }
  | { type: 'sources'; sources: MediaSources }
