import type { EngineOverlay, EngineTimeline } from './engine.ts'

export type EngineRun = { uris: readonly string[]; everyUs: number }

export const unrolled = (timeline: EngineTimeline): EngineTimeline =>
  timeline.overlays.some((overlay) => overlay.run)
    ? { ...timeline, overlays: timeline.overlays.flatMap(framesOf) }
    : timeline

const framesOf = (overlay: EngineOverlay): EngineOverlay[] => {
  const run = overlay.run
  if (!run) return [overlay]
  const lengthUs = overlay.outUs - overlay.inUs
  return run.uris.flatMap((uri, index) => {
    const fromUs = index * run.everyUs
    const isLast = index === run.uris.length - 1
    const toUs = isLast ? lengthUs : Math.min(fromUs + run.everyUs, lengthUs)
    return toUs > fromUs
      ? [
          {
            ...overlay,
            id: `${overlay.id}-${index + 1}`,
            uri,
            startUs: overlay.startUs + fromUs,
            inUs: 0,
            outUs: toUs - fromUs,
            keyframes: overlay.keyframes.map((keyframe) => ({
              ...keyframe,
              offsetUs: keyframe.offsetUs - fromUs,
            })),
            run: null,
          },
        ]
      : []
  })
}
