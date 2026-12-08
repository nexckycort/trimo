import type { TransitionKind } from '@trimo/core'

export type PreviewTile = {
  opacity: number
  x: number
  y: number
  scale: number
  scaleX: number
  rotate: number
}

const HOLD = 0.2

export const previewProgress = (loop: number) => {
  return Math.min(Math.max((loop - HOLD) / (1 - 2 * HOLD), 0), 1)
}

const glitchJitter = (progress: number) => {
  const step = Math.min(Math.floor(progress * 10), 9)
  const strength = 1 - Math.abs(2 * progress - 1)
  return (((step * 0.56984) % 1) * 2 - 1) * 0.15 * strength
}

export const previewTile = (
  kind: TransitionKind,
  progress: number,
  incoming: boolean
): PreviewTile => {
  const p = progress
  const still = { opacity: 1, x: 0, y: 0, scale: 1, scaleX: 1, rotate: 0 }
  const crossfade = incoming ? { ...still, opacity: p } : still
  switch (kind) {
    case 'fade':
      return {
        ...still,
        opacity: Math.min(Math.max(incoming ? 2 * p - 1 : 1 - 2 * p, 0), 1),
      }
    case 'slideLeft':
      return { ...still, x: incoming ? 1 - p : -p }
    case 'slideRight':
      return { ...still, x: incoming ? p - 1 : p }
    case 'slideUp':
      return { ...still, y: incoming ? 1 - p : -p }
    case 'zoomIn':
      return incoming ? crossfade : { ...still, scale: 1 + p }
    case 'zoomOut':
      return incoming ? { ...crossfade, scale: 2 - p } : still
    case 'wipe':
      return incoming ? { ...still, scaleX: p } : still
    case 'slideDown':
      return { ...still, y: incoming ? p - 1 : p }
    case 'zoomBlur':
      return incoming
        ? { ...crossfade, scale: 2 - p }
        : { ...still, scale: 1 + p }
    case 'spin':
      return {
        ...crossfade,
        scale: 1 - 0.5 * Math.sin(Math.PI * p),
        rotate: incoming ? 180 * p - 180 : 180 * p,
      }
    case 'flash':
    case 'glitch': {
      const shown = incoming === p >= 0.5
      const jitter = kind === 'glitch' ? glitchJitter(p) : 0
      return { ...still, opacity: shown ? 1 : 0, x: jitter }
    }
    default:
      return crossfade
  }
}

export const previewFlash = (kind: TransitionKind, progress: number) => {
  return kind === 'flash' ? 1 - Math.abs(2 * progress - 1) : 0
}

const FRAME_STEPS = 24

export const previewFrames = (kind: TransitionKind, incoming: boolean) =>
  Array.from({ length: FRAME_STEPS + 1 }, (_, step) => {
    const tile = previewTile(
      kind,
      previewProgress(step / FRAME_STEPS),
      incoming
    )
    return {
      opacity: tile.opacity,
      transform: `translate(${tile.x * 100}%, ${tile.y * 100}%) rotate(${tile.rotate}deg) scale(${tile.scale}) scaleX(${tile.scaleX})`,
    }
  })

export const previewFlashFrames = (kind: TransitionKind) =>
  Array.from({ length: FRAME_STEPS + 1 }, (_, step) => ({
    opacity: previewFlash(kind, previewProgress(step / FRAME_STEPS)),
  }))
