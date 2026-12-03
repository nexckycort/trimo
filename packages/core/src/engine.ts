import { fitFades } from './fades.ts'
import type {
  Canvas,
  FilterKind,
  Keyframe,
  MediaKind,
  Project,
  TextOverlay,
  Transform,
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
  fadeInUs: number
  fadeOutUs: number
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
  fadeInUs: number
  fadeOutUs: number
}

export type EngineOverlay = {
  id: string
  uri: string
  kind: 'video' | 'image'
  startUs: number
  inUs: number
  outUs: number
  sourceDurationUs: number
  width: number
  height: number
  transform: Transform
  keyframes: readonly Keyframe[]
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
  overlays: EngineOverlay[]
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
        ...fitFades(clip),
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
          ...fitFades({ ...clip, outUs }),
        },
      ]
    }),
    overlays: project.overlays.flatMap((overlay) => {
      const asset = project.assets[overlay.assetId]
      const outUs = Math.min(
        overlay.outUs,
        overlay.inUs + durationUs - overlay.startUs
      )
      if (!asset || asset.kind === 'audio' || outUs <= overlay.inUs) return []
      return [
        {
          id: overlay.id,
          uri: previewUris[asset.id] ?? asset.uri,
          kind: asset.kind,
          startUs: overlay.startUs,
          inUs: overlay.inUs,
          outUs,
          sourceDurationUs: asset.durationUs,
          width: asset.width,
          height: asset.height,
          transform: overlay.transform,
          keyframes: overlay.keyframes,
          volume: overlay.volume,
        },
      ]
    }),
  }
}
