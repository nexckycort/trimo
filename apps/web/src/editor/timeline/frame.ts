import type { Palette } from '@trimo/theme'
import type { Gesture } from './gesture'
import type { MediaCache } from './media-cache'
import type { LaneKind, Scene } from './scene'
import type { View } from './view'

export type Frame = {
  context: OffscreenCanvasRenderingContext2D
  width: number
  height: number
  palette: Palette
  scene: Scene
  view: View
  scrollY: number
  playheadUs: number
  hoverX: number
  selectedLane: LaneKind | null
  selectedIndex: number
  gesture: Gesture
  media: MediaCache
  rulerLabels: Map<number, string>
}
