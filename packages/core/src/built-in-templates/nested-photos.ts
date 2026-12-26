import {
  type Asset,
  createProject,
  type Project,
  type TextOverlay,
} from '../project.ts'
import { type Template, TEMPLATE_VERSION } from '../template.ts'
import { clamp } from '../timeline.ts'
import {
  clipsDurationUs,
  nestedClips,
  type NestedStyle,
  nestLayers,
} from './nested-layers.ts'
import {
  refitTemplateMusic,
  setTemplateMusic,
  type Song,
  songAsset,
} from './template-music.ts'

export const NESTED_PHOTOS_ID = 'built-in-nested-photos-2026'

const TURN_US = 1_400_000
const OPENING_US = 300_000

export const NESTED_PHOTOS_STYLE: NestedStyle = {
  prefix: 'nested-',
  stepUs: TURN_US / 9,
  scales: [0.825, 0.62, 0.47, 0.37, 0.3, 0.26, 0.235, 0.22],
  restingScale: 0.22,
  spots: [
    { x: 0.79, y: 0.18 },
    { x: 0.24, y: 0.75 },
    { x: 0.79, y: 0.76 },
    { x: 0.21, y: 0.42 },
    { x: 0.21, y: 0.24 },
    { x: 0.79, y: 0.79 },
    { x: 0.23, y: 0.76 },
    { x: 0.84, y: 0.37 },
    { x: 0.76, y: 0.2 },
  ],
}

export const MIN_NESTED_PHOTOS = 3
export const MAX_NESTED_PHOTOS = 20
const SAMPLE_PHOTOS = 10

export type NestedPhotosWords = { left: string; right: string }

export const nestedPhotosTemplate = (input: {
  name: string
  words: NestedPhotosWords
  poster: Pick<Asset, 'uri' | 'width' | 'height'>
  song: Song
}): Template => {
  const poster: Asset = {
    ...input.poster,
    id: `${NESTED_PHOTOS_ID}-poster`,
    kind: 'image',
    durationUs: 0,
  }
  return {
    version: TEMPLATE_VERSION,
    id: NESTED_PHOTOS_ID,
    name: input.name,
    createdAt: 0,
    project: setTemplateMusic(
      withPhotoCount(
        {
          ...createProject({ id: NESTED_PHOTOS_ID, name: input.name, now: 0 }),
          canvas: { width: 1440, height: 1080, fps: 30 },
          assets: { [poster.id]: poster },
          texts: [
            caption('left', input.words.left, 0.135),
            caption('right', input.words.right, 0.85),
          ],
        },
        poster.id,
        SAMPLE_PHOTOS
      ),
      songAsset(`${NESTED_PHOTOS_ID}-music-1`, input.song)
    ),
  }
}

export const nestedPhotosFor = (
  template: Template,
  photoCount: number
): Template => {
  const poster = template.project.clips[0]
  if (!poster || photoCount === 0) return template
  return {
    ...template,
    project: refitTemplateMusic(
      withPhotoCount(
        template.project,
        poster.assetId,
        clamp(photoCount, MIN_NESTED_PHOTOS, MAX_NESTED_PHOTOS)
      )
    ),
  }
}

const withPhotoCount = (
  project: Project,
  assetId: string,
  count: number
): Project => {
  const clips = nestedClips(
    NESTED_PHOTOS_STYLE,
    assetId,
    Array.from({ length: count }, (_, index) =>
      index === 0 ? OPENING_US : TURN_US
    )
  )
  const endUs = clipsDurationUs(clips)
  return nestLayers(
    {
      ...project,
      clips,
      texts: project.texts.map((text) => ({ ...text, endUs })),
    },
    NESTED_PHOTOS_STYLE
  )
}

const caption = (id: string, text: string, x: number): TextOverlay => ({
  id,
  text,
  startUs: 0,
  endUs: 0,
  x,
  y: 0.5,
  size: 0.044,
  color: '#ffffff',
  background: false,
  keyframes: [],
  font: 'ABeeZee-Regular',
  align: 'center',
  stroke: null,
  shadow: true,
  animIn: { kind: 'none', durationUs: 400_000 },
  animOut: { kind: 'none', durationUs: 400_000 },
})
