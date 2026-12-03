import { NativeModule, requireNativeModule, requireNativeView } from 'expo'
import type { ComponentType } from 'react'
import type {
  ExportProgressEvent,
  ExportVideoOptions,
  ExportVideoResult,
  PreviewViewProps,
  ProxyProgressEvent,
  VideoProbe,
} from './trimo-engine.types'

type TrimoEngineEvents = {
  onProxyProgress: (event: ProxyProgressEvent) => void
  onExportProgress: (event: ExportProgressEvent) => void
}

declare class TrimoEngineModule extends NativeModule<TrimoEngineEvents> {
  generateThumbnails(
    uri: string,
    timesUs: number[],
    maxSize: number
  ): Promise<string[]>
  createProxy(uri: string, assetId: string): Promise<string>
  probeAudio(uri: string): Promise<number>
  probeVideo(uri: string): Promise<VideoProbe>
  exportVideo(
    timeline: string,
    options: ExportVideoOptions
  ): Promise<ExportVideoResult>
  cancelExport(): Promise<void>
}

export const EXPORT_CANCELLED = 'ERR_EXPORT_CANCELLED'

export const TrimoEngine = requireNativeModule<TrimoEngineModule>('TrimoEngine')

export const PreviewView: ComponentType<PreviewViewProps> =
  requireNativeView('TrimoEngine')

export type {
  ExportProgressEvent,
  ExportVideoOptions,
  ExportVideoResult,
  PreviewViewProps,
  PreviewViewRef,
  ProxyProgressEvent,
  TimeUpdateEvent,
  VideoProbe,
} from './trimo-engine.types'
