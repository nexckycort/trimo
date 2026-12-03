import { NativeModule, requireNativeModule, requireNativeView } from 'expo'
import type { ComponentType } from 'react'
import type {
  BeatProgressEvent,
  CaptionProgressEvent,
  CaptionSegment,
  CaptionSource,
  ExportProgressEvent,
  ExportVideoOptions,
  ExportVideoResult,
  PreviewViewProps,
  ProxyProgressEvent,
  VideoProbe,
  ReverseProgressEvent,
  SpeechLocales,
} from './trimo-engine.types'

type TrimoEngineEvents = {
  onProxyProgress: (event: ProxyProgressEvent) => void
  onExportProgress: (event: ExportProgressEvent) => void
  onBeatProgress: (event: BeatProgressEvent) => void
  onReverseProgress: (event: ReverseProgressEvent) => void
  onCaptionProgress: (event: CaptionProgressEvent) => void
}

declare class TrimoEngineModule extends NativeModule<TrimoEngineEvents> {
  generateThumbnails(
    uri: string,
    timesUs: number[],
    maxSize: number
  ): Promise<string[]>
  createProxy(uri: string, assetId: string): Promise<string>
  extractFrame(
    uri: string,
    timeUs: number,
    maxSize: number,
    outputUri: string
  ): Promise<string>
  reverseVideo(
    uri: string,
    inUs: number,
    outUs: number,
    key: string,
    outputUri: string
  ): Promise<string>
  probeAudio(uri: string): Promise<number>
  probeVideo(uri: string): Promise<VideoProbe>
  detectBeats(uri: string, startUs: number, endUs: number): Promise<number[]>
  exportVideo(
    timeline: string,
    options: ExportVideoOptions
  ): Promise<ExportVideoResult>
  cancelExport(): Promise<void>
  requestSpeechPermission(): Promise<boolean>
  getSpeechLocales(): Promise<SpeechLocales>
  downloadSpeechLocale(locale: string): Promise<void>
  transcribe(
    sources: CaptionSource[],
    locale: string
  ): Promise<CaptionSegment[]>
  cancelTranscription(): Promise<void>
}

export const EXPORT_CANCELLED = 'ERR_EXPORT_CANCELLED'

export const TrimoEngine = requireNativeModule<TrimoEngineModule>('TrimoEngine')

export const PreviewView: ComponentType<PreviewViewProps> =
  requireNativeView('TrimoEngine')

export type {
  BeatProgressEvent,
  CaptionProgressEvent,
  CaptionSegment,
  CaptionSource,
  ExportProgressEvent,
  ExportVideoOptions,
  ExportVideoResult,
  PreviewViewProps,
  PreviewViewRef,
  ProxyProgressEvent,
  ReverseProgressEvent,
  SpeechLocales,
  TimeUpdateEvent,
  VideoProbe,
} from './trimo-engine.types'
