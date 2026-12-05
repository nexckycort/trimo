import {
  adjustmentsOf,
  filterSegmentsOf,
  isNeutral,
  type Overlay,
  overlayEndUs,
  type Project,
} from '@trimo/core'

export const withoutOverlay = (
  project: Project,
  overlayId: string | null
): Project =>
  overlayId === null
    ? project
    : {
        ...project,
        overlays: project.overlays.map((overlay) =>
          overlay.id === overlayId ? transparent(overlay) : overlay
        ),
      }

const transparent = (overlay: Overlay): Overlay => ({
  ...overlay,
  transform: { ...overlay.transform, opacity: 0 },
  keyframes: overlay.keyframes.map((key) => ({
    ...key,
    transform: { ...key.transform, opacity: 0 },
  })),
})

export const mirrorsExactly = (project: Project, overlay: Overlay) =>
  !overlay.mask &&
  !overlay.chroma &&
  !overlay.cutout &&
  (overlay.blend ?? 'normal') === 'normal' &&
  isNeutral(adjustmentsOf(overlay)) &&
  !filterSegmentsOf(project).some(
    (filter) =>
      filter.startUs < overlayEndUs(overlay) && filter.endUs > overlay.startUs
  )

export const overlaySourceUs = (overlay: Overlay, timeUs: number) =>
  timeUs < overlay.startUs || timeUs >= overlayEndUs(overlay)
    ? null
    : overlay.inUs + Math.round(timeUs) - overlay.startUs
