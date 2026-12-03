import { requireNativeModule, requireNativeView } from 'expo'
import type { ComponentType } from 'react'
import type { PreviewViewProps } from './trimo-engine.types'

type TrimoEngineModule = {
  generateThumbnails: (
    uri: string,
    timesUs: number[],
    maxSize: number
  ) => Promise<string[]>
}

export const TrimoEngine = requireNativeModule<TrimoEngineModule>('TrimoEngine')

export const PreviewView: ComponentType<PreviewViewProps> =
  requireNativeView('TrimoEngine')

export type {
  PreviewViewProps,
  PreviewViewRef,
  TimeUpdateEvent,
} from './trimo-engine.types'
