import { NativeModule, requireNativeModule, requireNativeView } from 'expo'
import type { ComponentType } from 'react'
import type {
  PreviewViewProps,
  ProxyProgressEvent,
} from './trimo-engine.types'

type TrimoEngineEvents = {
  onProxyProgress: (event: ProxyProgressEvent) => void
}

declare class TrimoEngineModule extends NativeModule<TrimoEngineEvents> {
  generateThumbnails(
    uri: string,
    timesUs: number[],
    maxSize: number
  ): Promise<string[]>
  createProxy(uri: string, assetId: string): Promise<string>
}

export const TrimoEngine = requireNativeModule<TrimoEngineModule>('TrimoEngine')

export const PreviewView: ComponentType<PreviewViewProps> =
  requireNativeView('TrimoEngine')

export type {
  PreviewViewProps,
  PreviewViewRef,
  ProxyProgressEvent,
  TimeUpdateEvent,
} from './trimo-engine.types'
