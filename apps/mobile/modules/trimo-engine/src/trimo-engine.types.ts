import type { Ref } from 'react'
import type { ViewProps } from 'react-native'

export type TimeUpdateEvent = { timeUs: number; advancing?: boolean }

export type TimelineErrorEvent = { message: string }

export type TimelineAppliedEvent = { revision: number }

export type PreviewErrorEvent = { message: string; uris: string[] }

export type ProxyProgressEvent = { assetId: string; progress: number }

export type ReverseProgressEvent = { key: string; progress: number }

export type CutoutProgressEvent = { key: string; progress: number }

export type MotionProgressEvent = { key: string; progress: number }

export type CutoutMatte = { uri: string; width: number; height: number }

export type ExportProgressEvent = { progress: number }

export type AudioEnergy = {
  hasAudio: boolean
  windowUs: number
  energies: number[]
}

export type BeatProgressEvent = { progress: number }

export type ExportVideoOptions = {
  allowFileFallback?: boolean
  width: number
  height: number
  fps: number
  videoBitrate: number
  audioBitrate: number
  videoCodec: 'h264' | 'hevc'
  audioOnly: boolean
  audioContainer?: 'm4a' | 'wav'
  gainDb?: number
  gif?: boolean
  gifDelays?: number[]
}

export type ExportCapabilities = { hevc: boolean; maxFrameRate: number }

export type SourceFormat = {
  mime: string | null
  width: number | null
  height: number | null
  profile: number | null
  hdr: boolean
}

export type VideoShot = {
  timeUs: number
  left: number
  top: number
  right: number
  bottom: number
  maxSize: number
  outputUri: string
}

export type TextImage = { uri: string; width: number; height: number }

export type ArchiveProgressEvent = { progress: number }

export type ArchiveFileEntry = { path: string; uri: string }

export type LoudnessReading = {
  integratedLufs: number | null
  truePeakDbtp: number | null
  loudnessRangeLu: number | null
  momentary: number[]
}

export type ExportVideoResult = {
  uri: string
  fileUri: string
  destination?: 'temporary'
}

export type VideoProbe = { durationUs: number; width: number; height: number }

export type CaptionProgressEvent = { progress: number }

export type CaptionSource = {
  uri: string
  inUs: number
  outUs: number
  offsetUs: number
}

export type TranscribeOptions = { exactWordEnds?: boolean }

export type CaptionSegment = {
  text: string
  startUs: number
  endUs: number
  words: { text: string; startUs: number; endUs: number }[]
}

export type SpeechLocales = {
  available: boolean
  installed: string[]
  downloadable: string[]
}

export type PreviewViewRef = {
  play: () => Promise<void>
  pause: () => Promise<void>
  seek: (timeUs: number) => Promise<void>
  setScrubbing: (enabled: boolean) => Promise<void>
  setMuted: (muted: boolean) => Promise<void>
  setCrop: (
    atUs: number,
    left: number,
    top: number,
    right: number,
    bottom: number
  ) => Promise<void>
  getCurrentTime: () => Promise<number>
}

export type PreviewViewProps = ViewProps & {
  ref?: Ref<PreviewViewRef>
  timeline: string
  timelineRevision?: number
  onTimeUpdate?: (event: { nativeEvent: TimeUpdateEvent }) => void
  onPlaybackEnded?: () => void
  onPlaybackInterrupted?: () => void
  onTimelineError?: (event: { nativeEvent: TimelineErrorEvent }) => void
  onError?: (event: { nativeEvent: PreviewErrorEvent }) => void
  onTimelineApplied?: (event: { nativeEvent: TimelineAppliedEvent }) => void
}

export type PickMediaOptions = {
  videosOnly: boolean
  multiple: boolean
  limit: number
  keepAccess: boolean
  copyDirectory: string
}

export type PickedMedia = {
  uri: string
  kind: 'video' | 'image'
  durationUs: number
  width: number
  height: number
  bytes: number
}
