import type { LaneMetrics } from '@trimo/core'

export const RULER_HEIGHT = 28
export const TRACK_TOP = RULER_HEIGHT + 8
export const TRACK_HEIGHT = 64
export const CLIP_GAP = 2
export const HANDLE_WIDTH = 8
export const SNAP_PX = 8
export const PLAYHEAD_HIT_PX = 5
export const DRAG_THRESHOLD_PX = 3
export const ROW_GAP = 4
export const KEYFRAME_INSET = 8
export const KEYFRAME_HIT_PX = 14

export const LANES: LaneMetrics = {
  overlayTop: TRACK_TOP + TRACK_HEIGHT + 8,
  overlayHeight: 32,
  audioHeight: 36,
  filterHeight: 22,
  textHeight: 24,
  laneGap: 8,
  rowGap: ROW_GAP,
  bottomPadding: 16,
}
