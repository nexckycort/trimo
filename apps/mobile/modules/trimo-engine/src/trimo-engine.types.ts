import type { Ref } from 'react'
import type { ViewProps } from 'react-native'

export type TimeUpdateEvent = { timeUs: number }

export type ProxyProgressEvent = { assetId: string; progress: number }

export type PreviewViewRef = {
  play: () => Promise<void>
  pause: () => Promise<void>
  seek: (timeUs: number) => Promise<void>
  setScrubbing: (enabled: boolean) => Promise<void>
  getCurrentTime: () => Promise<number>
}

export type PreviewViewProps = ViewProps & {
  ref?: Ref<PreviewViewRef>
  timeline: string
  onTimeUpdate?: (event: { nativeEvent: TimeUpdateEvent }) => void
  onPlaybackEnded?: () => void
}
