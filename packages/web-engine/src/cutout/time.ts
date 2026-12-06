import type { EngineCutout, EngineOverlay } from '@trimo/core'

export const matteTimeUs = (
  overlay: Pick<EngineOverlay, 'startUs' | 'inUs' | 'outUs'>,
  cutout: Pick<EngineCutout, 'kind' | 'offsetUs'>,
  timelineUs: number
) => {
  const elapsedUs = timelineUs - overlay.startUs
  if (elapsedUs < 0 || elapsedUs >= overlay.outUs - overlay.inUs)
    return undefined
  return cutout.kind === 'image' ? 0 : cutout.offsetUs + elapsedUs
}
