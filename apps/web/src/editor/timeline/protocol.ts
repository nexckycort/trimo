import type { Project } from '@trimo/core'
import type { Palette } from '@trimo/theme'
import type { KeyAction } from './keys'
import type { TimelineOp } from './ops'
import type { PlayheadCell } from './playhead'
import type { FilterLabels, TimelineSelection } from './scene'
import type { ScrollThumb } from './view'

export type Size = { width: number; height: number; dpr: number }

export type ViewState = { startUs: number; pxPerSecond: number }

export type PointerPhase = 'down' | 'move' | 'up' | 'cancel' | 'leave'

export type TimelineCommand =
  | {
      type: 'init'
      canvas: OffscreenCanvas
      overlay: OffscreenCanvas
      playhead: PlayheadCell
      media: MessagePort
      view: ViewState | null
      size: Size
      palette: Palette
      labels: FilterLabels
    }
  | { type: 'resize'; size: Size }
  | { type: 'palette'; palette: Palette }
  | { type: 'project'; project: Project }
  | { type: 'selection'; selection: TimelineSelection }
  | { type: 'agentTouched'; ids: readonly string[] }
  | {
      type: 'pointer'
      phase: PointerPhase
      x: number
      y: number
      additive: boolean
    }
  | {
      type: 'wheel'
      x: number
      dx: number
      dy: number
      zoom: boolean
      horizontal: boolean
    }
  | { type: 'key'; action: KeyAction }
  | { type: 'scrollTo'; start: number; held: boolean }
  | { type: 'follow'; clock: PlayheadCell | null }
  | { type: 'seek'; timeUs: number }
  | { type: 'dropAt'; x: number; y: number; assetId: string }

export type Cursor =
  | 'default'
  | 'ew-resize'
  | 'grab'
  | 'grabbing'
  | 'pointer'
  | 'text'

export type TimelineEvent =
  | { type: 'seek'; timeUs: number }
  | { type: 'select'; selection: TimelineSelection }
  | { type: 'commit'; op: TimelineOp }
  | { type: 'cursor'; cursor: Cursor }
  | { type: 'playhead'; x: number | null }
  | { type: 'scroll'; thumb: ScrollThumb; y: number }
  | { type: 'gesture'; active: boolean }
  | { type: 'view'; view: ViewState }
  | { type: 'drop'; timeUs: number; assetId: string }
