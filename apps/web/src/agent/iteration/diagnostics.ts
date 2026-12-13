import { toEngineTimeline, type Project } from '@trimo/core'

// Include adjacent transitions and global state so a change outside the sample still invalidates it.
export function frameDependencies(
  project: Project,
  timeUs: number,
  stabilization: Readonly<Record<string, string>>
) {
  const t = toEngineTimeline(project, {}, stabilization)
  return JSON.stringify({
    canvas: t.canvas,
    background: t.background,
    segments: t.segments.filter(
      (s) =>
        timeUs >= s.startUs &&
        timeUs < s.startUs + Math.round((s.outUs - s.inUs) / s.speed)
    ),
    texts: t.texts.filter((s) => timeUs >= s.startUs && timeUs < s.endUs),
    overlays: t.overlays.filter(
      (s) => timeUs >= s.startUs && timeUs < s.startUs + s.outUs - s.inUs
    ),
    filters: t.filters.filter((s) => timeUs >= s.startUs && timeUs < s.endUs),
  })
}
