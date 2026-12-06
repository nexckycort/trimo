import type { TransitionKind } from '@trimo/core'

const ZOOM = 1
const MAX_BLUR = 0.04
const WIPE_EDGE = 0.02

export const TRANSITION_FLOATS = 20

const OUTGOING = 0
const INCOMING = 8
const WIPE = 16

export const writeTransition = (
  out: Float32Array,
  kind: TransitionKind,
  progress: number,
  aspect: number
) => {
  const p = Math.min(1, Math.max(0, progress))
  out.fill(0)
  out[OUTGOING + 2] = 1
  out[INCOMING + 2] = 1
  out[OUTGOING + 3] = 1
  out[INCOMING + 3] = kind === 'fade' || kind.startsWith('slide') ? 1 : p
  if (kind === 'fade') {
    out[OUTGOING + 3] = Math.max(0, 1 - 2 * p)
    out[INCOMING + 3] = Math.max(0, 2 * p - 1)
  }
  if (kind === 'slideLeft') {
    out[OUTGOING] = -p
    out[INCOMING] = 1 - p
  }
  if (kind === 'slideRight') {
    out[OUTGOING] = p
    out[INCOMING] = p - 1
  }
  if (kind === 'slideUp') {
    out[OUTGOING + 1] = -p
    out[INCOMING + 1] = 1 - p
  }
  if (kind === 'zoomIn') out[OUTGOING + 2] = 1 + ZOOM * p
  if (kind === 'zoomOut') out[INCOMING + 2] = 1 + ZOOM * (1 - p)
  if (kind === 'wipe') {
    out[INCOMING + 3] = 1
    out[WIPE] = -WIPE_EDGE + p * (1 + 2 * WIPE_EDGE)
    out[WIPE + 1] = 1
    out[WIPE + 2] = WIPE_EDGE
  }
  if (kind === 'blur') {
    out[OUTGOING + 4] = MAX_BLUR * p
    out[OUTGOING + 5] = MAX_BLUR * p * aspect
    out[INCOMING + 4] = MAX_BLUR * (1 - p)
    out[INCOMING + 5] = MAX_BLUR * (1 - p) * aspect
  }
}
