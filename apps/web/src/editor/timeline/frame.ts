import type { Palette } from '@trimo/theme'
import type { Gesture } from './gesture'
import type { MediaCache } from './media-cache'
import type { Scene, SelectionLane } from './scene'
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
  selectedLane: SelectionLane | null
  selectedIndex: number
  picked: { has: (key: string) => boolean }
  agentTouched: { has: (id: string) => boolean }
  gesture: Gesture
  media: MediaCache
  rulerLabels: Map<number, string>
  keyframesUs: number[]
}
