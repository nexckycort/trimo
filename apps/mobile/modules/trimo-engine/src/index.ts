import { NativeModule, requireNativeModule, requireNativeView } from 'expo'
import type { ComponentType } from 'react'
import type {
  ArchiveFileEntry,
  AudioEnergy,
  ArchiveProgressEvent,
  ExportCapabilities,
  SourceFormat,
  TextImage,
  BeatProgressEvent,
  CaptionProgressEvent,
  CaptionSegment,
  CaptionSource,
  CutoutMatte,
  CutoutProgressEvent,
  ExportProgressEvent,
  ExportVideoOptions,
  ExportVideoResult,
  LoudnessReading,
  MotionProgressEvent,
  PickedMedia,
  PickMediaOptions,
  PreviewViewProps,
  ProxyProgressEvent,
  VideoProbe,
  ReverseProgressEvent,
  SpeechLocales,
  TranscribeOptions,
  VideoShot,
} from './trimo-engine.types'

type TraceSection = 'open-project' | 'edit' | 'import' | 'play-tap'

type TrimoEngineEvents = {
  onProxyProgress: (event: ProxyProgressEvent) => void
  onExportProgress: (event: ExportProgressEvent) => void
  onBeatProgress: (event: BeatProgressEvent) => void
  onReverseProgress: (event: ReverseProgressEvent) => void
  onCutoutProgress: (event: CutoutProgressEvent) => void
  onMotionProgress: (event: MotionProgressEvent) => void
  onCaptionProgress: (event: CaptionProgressEvent) => void
  onArchiveProgress: (event: ArchiveProgressEvent) => void
}

declare class TrimoEngineModule extends NativeModule<TrimoEngineEvents> {
  traceBegin(name: TraceSection): void
  traceEnd(name: TraceSection): void
  reportFullyDrawn(): void
  pickMedia(options: PickMediaOptions): Promise<PickedMedia[]>
  importMedia?(uris: string[], copyDirectory: string): Promise<PickedMedia[]>
  unreadableMedia(uris: string[]): Promise<string[]>
  mediaFiles?(uris: string[]): Promise<string[]>
  keptMedia?(): Promise<string[]>
  releaseMedia?(uris: string[]): Promise<void>
  generateThumbnails(
    uri: string,
    timesUs: number[],
    maxSize: number
  ): Promise<string[]>
  cachedProxy?(assetId: string, durationUs: number): string | null
  createProxy(uri: string, assetId: string): Promise<string>
  extractFrame(
    uri: string,
    timeUs: number,
    maxSize: number,
    outputUri: string
  ): Promise<string>
  extractShots(uri: string, shots: readonly VideoShot[]): Promise<void>
  renderTextImage(
    textJson: string,
    frameWidth: number,
    frameHeight: number,
    outputUri: string
  ): Promise<TextImage>
  reverseVideo(
    uri: string,
    inUs: number,
    outUs: number,
    key: string,
    outputUri: string
  ): Promise<string>
  createCutout(
    uri: string,
    kind: 'video' | 'image',
    inUs: number,
    outUs: number,
    key: string,
    outputUri: string
  ): Promise<CutoutMatte>
  cancelCutout(): Promise<void>
  analyzeMotion(uri: string, key: string, outputUri: string): Promise<string>
  cancelMotionAnalysis(key: string): Promise<void>
  probeAudio(uri: string): Promise<number>
  probeVideo(uri: string): Promise<VideoProbe>
  detectBeats(uri: string, startUs: number, endUs: number): Promise<number[]>
  measureAudioEnergy(
    uri: string,
    startUs: number,
    endUs: number
  ): Promise<AudioEnergy>
  exportVideo(
    timeline: string,
    options: ExportVideoOptions
  ): Promise<ExportVideoResult>
  measureLoudness(timeline: string): Promise<LoudnessReading>
  cancelExport(): Promise<void>
  exportCapabilities(uris: string[]): Promise<ExportCapabilities>
  sourceFormats?(uris: string[]): Promise<SourceFormat[]>
  packArchive(entries: ArchiveFileEntry[], name: string): Promise<string>
  unpackArchive(uri: string, directory: string): Promise<string[]>
  cancelArchive(): Promise<void>
  requestSpeechPermission(): Promise<boolean>
  getSpeechLocales(): Promise<SpeechLocales>
  downloadSpeechLocale(locale: string): Promise<void>
  transcribe(
    sources: CaptionSource[],
    locale: string,
    options?: TranscribeOptions
  ): Promise<CaptionSegment[]>
  cancelTranscription(): Promise<void>
}

export const EXPORT_CANCELLED = 'ERR_EXPORT_CANCELLED'
export const VIDEO_CODEC_FAILED = 'ERR_VIDEO_CODEC'
export const ARCHIVE_CANCELLED = 'ERR_ARCHIVE_CANCELLED'
export const ARCHIVE_NO_SPACE = 'ERR_ARCHIVE_NO_SPACE'
export const ARCHIVE_INVALID = 'ERR_ARCHIVE_INVALID'

export const TrimoEngine = requireNativeModule<TrimoEngineModule>('TrimoEngine')

export const PreviewView: ComponentType<PreviewViewProps> =
  requireNativeView('TrimoEngine')

export type {
  ArchiveFileEntry,
  AudioEnergy,
  ArchiveProgressEvent,
  ExportCapabilities,
  BeatProgressEvent,
  CaptionProgressEvent,
  CaptionSegment,
  CaptionSource,
  CutoutMatte,
  CutoutProgressEvent,
  ExportProgressEvent,
  ExportVideoOptions,
  ExportVideoResult,
  LoudnessReading,
  MotionProgressEvent,
  PickedMedia,
  PickMediaOptions,
  PreviewViewProps,
  PreviewViewRef,
  ProxyProgressEvent,
  ReverseProgressEvent,
  SourceFormat,
  SpeechLocales,
  TextImage,
  TimelineAppliedEvent,
  TimelineErrorEvent,
  TimeUpdateEvent,
  TranscribeOptions,
  VideoProbe,
} from './trimo-engine.types'
