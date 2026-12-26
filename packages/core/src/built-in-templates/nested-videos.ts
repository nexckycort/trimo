import {
  type Asset,
  CLIP_TRANSFORM,
  createProject,
  type Overlay,
  type Project,
} from '../project.ts'
import type { Picks } from '../template-picks.ts'
import { type Template, TEMPLATE_VERSION } from '../template.ts'
import { clamp } from '../timeline.ts'
import {
  clipsDurationUs,
  isNestedBy,
  nestedClips,
  type NestedStyle,
  nestLayers,
  stillIdOf,
} from './nested-layers.ts'
import {
  refitTemplateMusic,
  setTemplateMusic,
  type Song,
  songAsset,
} from './template-music.ts'

export const NESTED_VIDEOS_ID = 'built-in-nested-videos-2026'

const TURN_US = 1_970_000
const OPENING_US = 180_000
const CLOSING_US = 3_070_000

export const MIN_NESTED_VIDEOS = 3
export const MAX_NESTED_VIDEOS = 12
const SAMPLE_VIDEOS = 8
const STILL_LONG_SIDE = 480

export const NESTED_VIDEOS_STYLE: NestedStyle = {
  prefix: 'video-nested-',
  stepUs: TURN_US / 13,
  scales: [0.755, 0.588, 0.429, 0.316, 0.249, 0.196, 0.173, 0.16, 0.15],
  restingScale: 0.15,
  spots: [
    { x: 0.28, y: 0.314 },
    { x: 0.522, y: 0.125 },
    { x: 0.7, y: 0.49 },
    { x: 0.55, y: 0.714 },
    { x: 0.227, y: 0.461 },
    { x: 0.114, y: 0.147 },
    { x: 0.625, y: 0.306 },
  ],
}

const DUST_ID = 'film-dust'
const DUST_SCALE = 1.5
const DUST_PLACES = [
  { x: 0.31, y: 0.62, rotation: 0 },
  { x: 0.7, y: 0.36, rotation: 180 },
  { x: 0.52, y: 0.71, rotation: 180 },
  { x: 0.27, y: 0.3, rotation: 0 },
  { x: 0.66, y: 0.55, rotation: 0 },
  { x: 0.4, y: 0.44, rotation: 180 },
  { x: 0.73, y: 0.7, rotation: 0 },
] as const

type Picture = Pick<Asset, 'uri' | 'width' | 'height'>

export const nestedVideosTemplate = (input: {
  name: string
  poster: Picture
  dust: Picture
  song: Song
}): Template => {
  const poster = picture(`${NESTED_VIDEOS_ID}-poster`, input.poster)
  const dust = picture(`${NESTED_VIDEOS_ID}-dust`, input.dust)
  return {
    version: TEMPLATE_VERSION,
    id: NESTED_VIDEOS_ID,
    name: input.name,
    createdAt: 0,
    project: setTemplateMusic(
      withVideoCount(
        {
          ...createProject({ id: NESTED_VIDEOS_ID, name: input.name, now: 0 }),
          canvas: { width: 1920, height: 1080, fps: 30 },
          assets: { [poster.id]: poster, [dust.id]: dust },
          overlays: [dustLayer(dust.id, 0)],
        },
        poster.id,
        SAMPLE_VIDEOS,
        CLOSING_US
      ),
      songAsset(`${NESTED_VIDEOS_ID}-music-1`, input.song)
    ),
  }
}

export const nestedVideosFor = (template: Template, picks: Picks): Template => {
  const poster = template.project.clips[0]
  if (!poster || picks.length === 0) return template
  const count = clamp(picks.length, MIN_NESTED_VIDEOS, MAX_NESTED_VIDEOS)
  const last = picks[(count - 1) % picks.length]
  return {
    ...template,
    project: refitTemplateMusic(
      withVideoCount(
        template.project,
        poster.assetId,
        count,
        last?.kind === 'video'
          ? clamp(last.durationUs, TURN_US, CLOSING_US)
          : CLOSING_US
      )
    ),
  }
}

export const nestedVideoStills = (project: Project) =>
  isNestedBy(project, NESTED_VIDEOS_STYLE)
    ? project.clips.flatMap((clip, index) => {
        const asset = project.assets[clip.assetId]
        const known =
          project.assets[stillIdOf(clip.assetId)] !== undefined ||
          project.clips.findIndex((other) => other.assetId === clip.assetId) <
            index
        return asset?.kind === 'video' && !known
          ? [
              {
                asset,
                atUs: clip.outUs,
                stillId: stillIdOf(asset.id),
                longSide: STILL_LONG_SIDE,
              },
            ]
          : []
      })
    : []

export const addStills = (
  project: Project,
  stills: readonly Asset[]
): Project =>
  stills.length === 0
    ? project
    : {
        ...project,
        assets: {
          ...project.assets,
          ...Object.fromEntries(stills.map((still) => [still.id, still])),
        },
      }

const withVideoCount = (
  project: Project,
  assetId: string,
  count: number,
  closingUs: number
): Project => {
  const clips = nestedClips(
    NESTED_VIDEOS_STYLE,
    assetId,
    Array.from({ length: count }, (_, index) => {
      if (index === 0) return OPENING_US
      return index === count - 1 ? closingUs : TURN_US
    })
  )
  const endUs = clipsDurationUs(clips)
  return nestLayers(
    {
      ...project,
      clips,
      filters: [
        {
          id: 'grade',
          startUs: 0,
          endUs,
          kind: 'tealOrange',
          intensity: 0.35,
        },
      ],
      overlays: project.overlays.map((overlay) =>
        overlay.id === DUST_ID ? dustLayer(overlay.assetId, endUs) : overlay
      ),
    },
    NESTED_VIDEOS_STYLE
  )
}

const dustAt = (step: number) => ({
  ...CLIP_TRANSFORM,
  ...DUST_PLACES[step % DUST_PLACES.length],
  scale: DUST_SCALE,
})

const dustLayer = (assetId: string, endUs: number): Overlay => ({
  id: DUST_ID,
  assetId,
  startUs: 0,
  inUs: 0,
  outUs: Math.max(endUs, 1),
  transform: dustAt(0),
  keyframes: Array.from(
    { length: Math.ceil(endUs / NESTED_VIDEOS_STYLE.stepUs) },
    (_, step) => ({
      offsetUs: Math.round(step * NESTED_VIDEOS_STYLE.stepUs),
      transform: dustAt(step),
      easing: 'hold' as const,
    })
  ),
  volume: 0,
})

const picture = (id: string, source: Picture): Asset => ({
  id,
  uri: source.uri,
  width: source.width,
  height: source.height,
  kind: 'image',
  durationUs: 0,
})
