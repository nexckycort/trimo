import type { Canvas, MediaKind, Project } from './project.ts'
import { layoutClips } from './timeline.ts'

export type EngineSegment = {
  clipId: string
  uri: string
  kind: MediaKind
  startUs: number
  inUs: number
  outUs: number
  sourceDurationUs: number
}

export const ENGINE_SCHEMA_VERSION = 1

export type EngineTimeline = {
  schemaVersion: typeof ENGINE_SCHEMA_VERSION
  durationUs: number
  canvas: Canvas
  segments: EngineSegment[]
}

export const toEngineTimeline = (
  project: Project,
  previewUris: Readonly<Record<string, string>> = {}
): EngineTimeline => {
  const segments = layoutClips(project.clips).flatMap((clip) => {
    const asset = project.assets[clip.assetId]
    if (!asset) return []
    return [
      {
        clipId: clip.id,
        uri: previewUris[asset.id] ?? asset.uri,
        kind: asset.kind,
        startUs: clip.startUs,
        inUs: clip.inUs,
        outUs: clip.outUs,
        sourceDurationUs: asset.durationUs,
      },
    ]
  })
  const last = segments.at(-1)
  return {
    schemaVersion: ENGINE_SCHEMA_VERSION,
    durationUs: last ? last.startUs + last.outUs - last.inUs : 0,
    canvas: project.canvas,
    segments,
  }
}
