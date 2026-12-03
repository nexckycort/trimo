import type {
  Canvas,
  FilterKind,
  MediaKind,
  Project,
  TextOverlay,
} from './project.ts'
import { layoutClips } from './timeline.ts'

export type EngineSegment = {
  clipId: string
  uri: string
  kind: MediaKind
  startUs: number
  inUs: number
  outUs: number
  sourceDurationUs: number
  volume: number
  filter: FilterKind | null
}

export type EngineText = TextOverlay

export type EngineAudio = {
  id: string
  uri: string
  startUs: number
  inUs: number
  outUs: number
  sourceDurationUs: number
  volume: number
}

export const ENGINE_SCHEMA_VERSION = 2

export type EngineTimeline = {
  schemaVersion: typeof ENGINE_SCHEMA_VERSION
  durationUs: number
  canvas: Canvas
  segments: EngineSegment[]
  texts: EngineText[]
  audio: EngineAudio[]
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
        volume: clip.volume,
        filter: clip.filter,
      },
    ]
  })
  const last = segments.at(-1)
  const durationUs = last ? last.startUs + last.outUs - last.inUs : 0
  return {
    schemaVersion: ENGINE_SCHEMA_VERSION,
    durationUs,
    canvas: project.canvas,
    segments,
    texts: project.texts
      .map((text) => ({ ...text, endUs: Math.min(text.endUs, durationUs) }))
      .filter((text) => text.endUs > text.startUs),
    audio: project.audioClips.flatMap((clip) => {
      const asset = project.assets[clip.assetId]
      const outUs = Math.min(clip.outUs, clip.inUs + durationUs - clip.startUs)
      if (!asset || outUs <= clip.inUs) return []
      return [
        {
          id: clip.id,
          uri: asset.uri,
          startUs: clip.startUs,
          inUs: clip.inUs,
          outUs,
          sourceDurationUs: asset.durationUs,
          volume: clip.volume,
        },
      ]
    }),
  }
}
