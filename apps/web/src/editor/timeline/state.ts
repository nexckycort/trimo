import type { Palette } from '@trimo/theme'
import type { Overlay } from './draw-overlay'
import type { Frame } from './frame'
import { NO_GESTURE } from './gesture'
import { createMediaCache } from './media-cache'
import { picked } from './picked'
import type { PlayheadCell } from './playhead'
import type { Cursor } from './protocol'
import type {
  FilterLabels,
  Scene,
  SelectionLane,
  TimelineSelection,
} from './scene'
import { DEFAULT_PX_PER_SECOND } from './view'

const media = createMediaCache()

export const state = {
  context: null as OffscreenCanvasRenderingContext2D | null,
  canvas: null as OffscreenCanvas | null,
  overlayCanvas: null as OffscreenCanvas | null,
  overlay: null as Overlay | null,
  playhead: null as PlayheadCell | null,
  follow: null as PlayheadCell | null,
  port: null as MessagePort | null,
  viewSeen: { startUs: 0, pxPerSecond: 0 },
  viewChangedMs: 0,
  viewReported: true,
  width: 0,
  height: 0,
  dpr: 1,
  palette: null as Palette | null,
  labels: null as FilterLabels | null,
  scene: null as Scene | null,
  view: { startUs: 0, pxPerSecond: DEFAULT_PX_PER_SECOND, width: 0 },
  fitted: false,
  scrollY: 0,
  selection: null as TimelineSelection,
  picked,
  agentTouched: new Set<string>(),
  selectedLane: null as SelectionLane | null,
  selectedIndex: -1,
  playheadUs: 0,
  gesture: NO_GESTURE,
  hoverX: -1,
  pointerX: -1,
  pointerY: -1,
  pressed: false,
  pressedKeyframe: null as { us: number; x: number; y: number } | null,
  scrubTargetsUs: [] as readonly number[],
  cursor: 'default' as Cursor,
  dirty: true,
  drawnPlayheadUs: 0,
  shownPlayheadX: null as number | null,
  shownThumb: { start: 0, size: 0 },
  shownScrollY: -1,
  scrollHeld: false,
  keyframesUs: [] as number[],
  lastFrameMs: 0,
  media,
  rulerLabels: new Map<number, string>(),
}

export type WorkerState = typeof state

export const drawable = (value: WorkerState): value is WorkerState & Frame =>
  value.context !== null && value.scene !== null && value.palette !== null
