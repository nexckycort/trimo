import type { Project } from '@trimo/core'
import type { Palette } from '@trimo/theme'
import type { KeyAction } from './keys'
import type { Waveform } from './media'
import type { TimelineOp } from './ops'
import type { PlayheadCell } from './playhead'
import type { FilterLabels, TimelineSelection } from './scene'

export type Size = { width: number; height: number; dpr: number }

export type PointerPhase = 'down' | 'move' | 'up' | 'cancel' | 'leave'

export type TimelineCommand =
  | {
      type: 'init'
      canvas: OffscreenCanvas
      playhead: PlayheadCell
      size: Size
      palette: Palette
      labels: FilterLabels
    }
  | { type: 'resize'; size: Size }
  | { type: 'palette'; palette: Palette }
  | { type: 'project'; project: Project }
  | { type: 'selection'; selection: TimelineSelection }
  | { type: 'pointer'; phase: PointerPhase; x: number; y: number }
  | {
      type: 'wheel'
      x: number
      dx: number
      dy: number
      zoom: boolean
      horizontal: boolean
    }
  | { type: 'key'; action: KeyAction }
  | {
      type: 'thumbnail'
      assetId: string
      sourceUs: number
      bitmap: ImageBitmap
    }
  | { type: 'waveform'; assetId: string; waveform: Waveform }

export type Cursor = 'default' | 'ew-resize' | 'grab' | 'grabbing' | 'text'

export type TimelineEvent =
  | { type: 'seek'; timeUs: number }
  | { type: 'select'; selection: TimelineSelection }
  | { type: 'commit'; op: TimelineOp }
  | { type: 'cursor'; cursor: Cursor }
  | { type: 'thumbnails'; requests: { assetId: string; sourceUs: number }[] }
  | { type: 'waveforms'; assetIds: string[] }
