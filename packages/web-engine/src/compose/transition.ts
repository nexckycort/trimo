import type { TransitionKind } from '@trimo/core'

const ZOOM = 1
const MAX_BLUR = 0.04
const WIPE_EDGE = 0.02
const SPIN_SHRINK = 0.5
const GLITCH_STEPS = 10

export const GLITCH_SLICES = 8
export const GLITCH_SHIFT = 0.08
export const GLITCH_SPLIT = 0.02

export const TRANSITION_FLOATS = 24

const OUTGOING = 0
const INCOMING = 8
const WIPE = 16
const EFFECT = 20

export const writeTransition = (
  out: Float32Array,
  kind: TransitionKind,
  progress: number,
  aspect: number
) => {
  const p = Math.min(1, Math.max(0, progress))
  out.fill(0, 0, TRANSITION_FLOATS)
  out[OUTGOING + 2] = 1
  out[INCOMING + 2] = 1
  out[OUTGOING + 3] = 1
  out[INCOMING + 3] =
    kind === 'fade' || kind === 'flash' || kind.startsWith('slide') ? 1 : p
  out[OUTGOING + 6] = 1
  out[INCOMING + 6] = 1
  out[EFFECT] = aspect
  if (kind === 'fade' || kind === 'flash') {
    out[OUTGOING + 3] = Math.max(0, 1 - 2 * p)
    out[INCOMING + 3] = Math.max(0, 2 * p - 1)
    out[EFFECT + 1] = kind === 'flash' ? 1 : 0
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
  if (kind === 'slideDown') {
    out[OUTGOING + 1] = p
    out[INCOMING + 1] = p - 1
  }
  if (kind === 'zoomIn' || kind === 'zoomBlur') out[OUTGOING + 2] = 1 + ZOOM * p
  if (kind === 'zoomOut' || kind === 'zoomBlur')
    out[INCOMING + 2] = 1 + ZOOM * (1 - p)
  if (kind === 'wipe') {
    out[INCOMING + 3] = 1
    out[WIPE] = -WIPE_EDGE + p * (1 + 2 * WIPE_EDGE)
    out[WIPE + 1] = 1
    out[WIPE + 2] = WIPE_EDGE
  }
  if (kind === 'blur' || kind === 'zoomBlur') {
    out[OUTGOING + 4] = MAX_BLUR * p
    out[OUTGOING + 5] = MAX_BLUR * p * aspect
    out[INCOMING + 4] = MAX_BLUR * (1 - p)
    out[INCOMING + 5] = MAX_BLUR * (1 - p) * aspect
  }
  if (kind === 'spin') {
    const shrink = 1 - SPIN_SHRINK * Math.sin(Math.PI * p)
    const turn = Math.PI * p
    out[OUTGOING + 2] = shrink
    out[INCOMING + 2] = shrink
    out[OUTGOING + 6] = Math.cos(turn)
    out[OUTGOING + 7] = Math.sin(turn)
    out[INCOMING + 6] = -Math.cos(turn)
    out[INCOMING + 7] = -Math.sin(turn)
  }
  if (kind === 'glitch') {
    out[INCOMING + 3] = p < 0.5 ? 0 : 1
    out[EFFECT + 2] = 1 - Math.abs(2 * p - 1)
    out[EFFECT + 3] = Math.min(Math.floor(p * GLITCH_STEPS), GLITCH_STEPS - 1)
  }
}
