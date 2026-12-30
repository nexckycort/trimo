import {
  type EngineDuck,
  engineDuck,
  enhanceVoiceOf,
  noiseReductionOf,
} from './audio-cleanup.ts'
import { audioClipEndUs, audioTrackOf } from './audio.ts'
import type { Scene } from './built-in-templates/backdrop.ts'
import { burstScene, isBurst } from './built-in-templates/burst-layers.ts'
import { FRAME_US } from './built-in-templates/slot-shots.ts'
import { isTunnel, tunnelScene } from './built-in-templates/tunnel-layers.ts'
import { animatedClipTransform } from './clip-animation.ts'
import { cutoutFeatherOf } from './cutout.ts'
import type { EngineRun } from './engine-runs.ts'
import { fitFades } from './fades.ts'
import { filterSegmentsOf } from './filter-segments.ts'
import { filterIntensityOf } from './filters.ts'
import { usedFonts } from './font-library.ts'
import type { Adjustments, BlendMode, Chroma } from './look-schema.ts'
import { adjustmentsOf } from './look.ts'
import { type EngineMask, engineMask } from './mask.ts'
import type {
  Asset,
  Background,
  Canvas,
  Clip,
  Crop,
  EffectKind,
  FilterKind,
  FilterSegment,
  Keyframe,
  MediaKind,
  Overlay,
  Project,
  TextLoop,
  TextOverlay,
  TextSpan,
  Transform,
  TransitionKind,
} from './project.ts'
import { stabilizationKey } from './stabilize.ts'
import { textLoopOf } from './text.ts'
import {
  audioClipDurationUs,
  audioSourceUs,
  clipDurationUs,
  layoutClips,
  projectEndUs,
} from './timeline.ts'
import { voiceProfiles, type VoiceProfile } from './voice-filter.ts'
import { spokenWordPieces } from './word-highlight.ts'

export type EngineSegment = {
  clipId: string
  uri: string
  kind: MediaKind
  startUs: number
  inUs: number
  outUs: number
  sourceDurationUs: number
  volume: number
  noiseReduction: number
  voiceProfile?: VoiceProfile
  enhanceVoice: boolean
  filter: EngineFilter | null
  effect: EngineEffect | null
  stabilize: EngineStabilize | null
  fadeInUs: number
  fadeOutUs: number
  speed: number
  adjust: Adjustments
  lut: EngineLut | null
  width: number
  height: number
  transform: Transform
  keyframes: readonly Keyframe[]
  crop: Crop
  flipX: boolean
  flipY: boolean
  mask: EngineMask | null
  transition: EngineTransition | null
}

export type EngineTransition = { kind: TransitionKind; durationUs: number }

export type EngineFilter = { kind: FilterKind; intensity: number }

export type EngineEffect = { kind: EffectKind; intensity: number }

export type EngineStabilize = { uri: string }

export type EngineFilterSegment = FilterSegment

export type EngineLut = { uri: string; intensity: number }

export type EngineText = Omit<TextOverlay, 'highlight' | 'wordStartsUs'> & {
  spans: readonly TextSpan[]
  animLoop: TextLoop
}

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
  speed: number
  noiseReduction: number
  voiceProfile?: VoiceProfile
  enhanceVoice: boolean
  duck: EngineDuck | null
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
  adjust: Adjustments
  chroma: Chroma | null
  mask: EngineMask | null
  blend: BlendMode
  cutout: EngineCutout | null
  run: EngineRun | null
}

export type EngineCutout = {
  uri: string
  kind: 'video' | 'image'
  offsetUs: number
  feather: number
}

export const ENGINE_SCHEMA_VERSION = 17

export type EngineTimeline = {
  schemaVersion: typeof ENGINE_SCHEMA_VERSION
  durationUs: number
  canvas: Canvas
  background: Background
  segments: EngineSegment[]
  texts: EngineText[]
  audio: EngineAudio[]
  overlays: EngineOverlay[]
  filters: EngineFilterSegment[]
  fonts: Record<string, string>
}

export const toEngineTimeline = (
  edited: Project,
  previewUris: Readonly<Record<string, string>> = {},
  stabilizationUris: Readonly<Record<string, string>> = {},
  options: { allowAudioWithoutMain?: boolean; staticTransforms?: boolean } = {}
): EngineTimeline => {
  const scene = sceneOf(edited)
  const runs = scene.runs
  const project = playableProject(scene.project)
  const placed = layoutClips(project.clips)
  const segments = placed.flatMap((clip, index) => {
    const asset = project.assets[clip.assetId]
    if (!asset) return []
    const reversedAsset = clip.reversed && project.assets[clip.reversed.assetId]
    const media =
      clip.reversed &&
      reversedAsset?.kind === 'video' &&
      clip.reversed.outUs >= clip.outUs &&
      clip.reversed.outUs - clip.inUs <= reversedAsset.durationUs
        ? {
            asset: reversedAsset,
            inUs: clip.reversed.outUs - clip.outUs,
            outUs: clip.reversed.outUs - clip.inUs,
          }
        : { asset, inUs: clip.inUs, outUs: clip.outUs }
    const fades = fitFades(clip, clip.endUs - clip.startUs, {
      inUs: placed[index - 1]?.transitionUs ?? 0,
      outUs: clip.transitionUs,
    })
    return [
      {
        clipId: clip.id,
        uri: previewUris[media.asset.id] ?? media.asset.uri,
        kind: media.asset.kind,
        startUs: clip.startUs,
        inUs: media.inUs,
        outUs: media.outUs,
        sourceDurationUs: media.asset.durationUs,
        volume: project.mainTrackMuted ? 0 : clip.volume,
        noiseReduction: noiseReductionOf(clip),
        enhanceVoice: enhanceVoiceOf(clip),
        ...(clip.voiceFilter && {
          voiceProfile: voiceProfiles[clip.voiceFilter],
        }),
        filter: engineFilter(clip),
        effect: clip.effect?.intensity ? clip.effect : null,
        stabilize: engineStabilize(clip, media.asset, stabilizationUris),
        ...fades,
        speed: clip.speed,
        adjust: adjustmentsOf(clip),
        lut: engineLut(project, clip),
        width: asset.width,
        height: asset.height,
        ...(options.staticTransforms
          ? { transform: clip.transform, keyframes: [] }
          : animatedClipTransform(clip, fades)),
        crop: clip.crop,
        flipX: clip.flipX,
        flipY: clip.flipY,
        mask: clip.mask ? engineMask(clip.mask, asset, clip) : null,
        transition:
          clip.transition && clip.transitionUs > 0
            ? { kind: clip.transition.kind, durationUs: clip.transitionUs }
            : null,
      },
    ]
  })
  const durationUs =
    segments.length > 0
      ? projectEndUs(project)
      : options.allowAudioWithoutMain
        ? standaloneAudioEndUs(project)
        : 0
  return {
    schemaVersion: ENGINE_SCHEMA_VERSION,
    durationUs,
    canvas: project.canvas,
    background: project.background,
    segments,
    texts: project.texts
      .map((text) => ({
        ...text,
        endUs: Math.min(text.endUs, durationUs),
        spans: text.spans ?? [],
        animLoop: textLoopOf(text),
      }))
      .filter((text) => text.endUs > text.startUs)
      .flatMap(spokenWordPieces),
    audio: project.audioClips.flatMap((clip) => {
      const asset = project.assets[clip.assetId]
      const outUs = Math.min(
        clip.outUs,
        clip.inUs + Math.floor(audioSourceUs(clip, durationUs - clip.startUs))
      )
      if (!asset || outUs <= clip.inUs) return []
      return [
        {
          id: clip.id,
          uri: asset.uri,
          startUs: clip.startUs,
          inUs: clip.inUs,
          outUs,
          sourceDurationUs: asset.durationUs,
          volume: audioTrackOf(project, clip.track).muted ? 0 : clip.volume,
          ...fitFades(clip, audioClipDurationUs({ ...clip, outUs })),
          speed: clip.speed ?? 1,
          noiseReduction: noiseReductionOf(clip),
          enhanceVoice: enhanceVoiceOf(clip),
          ...(clip.voiceFilter && {
            voiceProfile: voiceProfiles[clip.voiceFilter],
          }),
          duck: engineDuck(project, clip, outUs),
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
          adjust: adjustmentsOf(overlay),
          chroma: overlay.chroma ?? null,
          mask: overlay.mask ? engineMask(overlay.mask, asset) : null,
          blend: overlay.blend ?? 'normal',
          cutout: engineCutout(project, overlay),
          run: engineRun(project, runs.get(overlay.id)),
        },
      ]
    }),
    filters: filterSegmentsOf(project)
      .map((filter) => ({
        ...filter,
        endUs: Math.min(filter.endUs, durationUs),
      }))
      .filter(
        (filter) => filter.endUs > filter.startUs && filter.intensity > 0
      ),
    fonts: Object.fromEntries(
      usedFonts(project).map((font) => [font.id, font.uri])
    ),
  }
}

const sceneOf = (project: Project): Scene => {
  if (isTunnel(project)) return tunnelScene(project)
  return isBurst(project) ? burstScene(project) : { project, runs: new Map() }
}

const engineRun = (
  project: Project,
  assetIds: readonly string[] = []
): EngineRun | null =>
  assetIds.length > 1
    ? {
        uris: assetIds.flatMap((id) => project.assets[id]?.uri ?? []),
        everyUs: FRAME_US,
      }
    : null

export const standaloneAudioEndUs = (project: Project) =>
  project.overlays.reduce(
    (endUs, overlay) =>
      project.assets[overlay.assetId]?.kind === 'video'
        ? Math.max(endUs, overlay.startUs + overlay.outUs - overlay.inUs)
        : endUs,
    project.audioClips.reduce(
      (endUs, clip) =>
        project.assets[clip.assetId]
          ? Math.max(endUs, audioClipEndUs(clip))
          : endUs,
      0
    )
  )

const engineFilter = (clip: Clip): EngineFilter | null => {
  const intensity = filterIntensityOf(clip)
  if (!clip.filter || intensity === 0) return null
  return { kind: clip.filter, intensity }
}

const engineStabilize = (
  clip: Clip,
  asset: Asset,
  uris: Readonly<Record<string, string>>
): EngineStabilize | null => {
  const uri =
    clip.stabilize?.strength && asset.kind === 'video'
      ? uris[stabilizationKey(asset.id, clip.stabilize.strength)]
      : undefined
  return uri ? { uri } : null
}

const engineLut = (project: Project, clip: Clip): EngineLut | null => {
  const lut = clip.lut ? project.luts?.[clip.lut.lutId] : undefined
  if (!lut || !clip.lut || clip.lut.intensity === 0) return null
  return { uri: lut.uri, intensity: clip.lut.intensity }
}

const engineCutout = (
  project: Project,
  overlay: Overlay
): EngineCutout | null => {
  const matte = overlay.cutout && project.assets[overlay.cutout.matteAssetId]
  if (!overlay.cutout || !matte || matte.kind === 'audio') return null
  return {
    uri: matte.uri,
    kind: matte.kind,
    offsetUs: matte.kind === 'video' ? overlay.inUs - overlay.cutout.inUs : 0,
    feather: cutoutFeatherOf(overlay),
  }
}

const playableProject = (project: Project): Project => {
  const playable = (clip: Clip) => {
    const asset = project.assets[clip.assetId]
    return (
      asset &&
      asset.kind !== 'audio' &&
      (asset.kind === 'image' || clip.outUs <= asset.durationUs) &&
      clipDurationUs(clip) > 0
    )
  }
  const clips = project.clips.every(playable)
    ? project.clips
    : project.clips.flatMap((clip, index) => {
        if (!playable(clip)) return []
        const next = project.clips[index + 1]
        return [
          clip.transition && next && !playable(next)
            ? { ...clip, transition: null }
            : clip,
        ]
      })
  const fit = <T extends { assetId: string; inUs: number; outUs: number }>(
    items: readonly T[],
    excluded: 'audio' | 'image'
  ) => {
    const end = (item: T) => {
      const asset = project.assets[item.assetId]
      if (!asset || asset.kind === excluded) return 0
      return asset.kind === 'image'
        ? item.outUs
        : Math.min(asset.durationUs, item.outUs)
    }
    if (items.every((item) => end(item) === item.outUs)) return items
    return items.flatMap((item) => {
      const outUs = end(item)
      return outUs > item.inUs ? [{ ...item, outUs }] : []
    })
  }
  const audioClips = fit(project.audioClips, 'image')
  const overlays = fit(project.overlays, 'audio')
  return clips === project.clips &&
    audioClips === project.audioClips &&
    overlays === project.overlays
    ? project
    : { ...project, clips, audioClips, overlays }
}
