import type { Mask } from '../look-schema.ts'
import { normalizeMask } from '../mask.ts'
import {
  type Asset,
  type Clip,
  CLIP_FRAMING,
  CLIP_TRANSFORM,
  createProject,
  type Crop,
  type Keyframe,
  type Overlay,
  type Project,
  type TextOverlay,
  type Transform,
} from '../project.ts'
import { type Template, TEMPLATE_VERSION } from '../template.ts'
import { clamp, layoutClips } from '../timeline.ts'

export const NESTED_PHOTOS_ID = 'built-in-nested-photos-2026'

const TURN_US = 1_400_000
const STEPS_PER_TURN = 9
const OPENING_US = 300_000
const SCALES = [0.825, 0.62, 0.47, 0.37, 0.3, 0.26, 0.235, 0.22] as const
const RESTING_SCALE = 0.22
const MASK_RECT_SPAN = 0.8
const OVERLAY_PREFIX = 'nested-'

type Point = { x: number; y: number }

const SPOTS: readonly Point[] = [
  { x: 0.79, y: 0.18 },
  { x: 0.24, y: 0.75 },
  { x: 0.79, y: 0.76 },
  { x: 0.21, y: 0.42 },
  { x: 0.21, y: 0.24 },
  { x: 0.79, y: 0.79 },
  { x: 0.23, y: 0.76 },
  { x: 0.84, y: 0.37 },
  { x: 0.76, y: 0.2 },
]

export const NESTED_PHOTOS_SLOTS = SPOTS.length + 1
export const NESTED_PHOTOS_DURATION_US = OPENING_US + SPOTS.length * TURN_US

export type NestedPhotosWords = { left: string; right: string }

export const nestedPhotosTemplate = (input: {
  name: string
  words: NestedPhotosWords
  poster: Pick<Asset, 'uri' | 'width' | 'height'>
  musicUri: string
}): Template => {
  const poster: Asset = {
    ...input.poster,
    id: `${NESTED_PHOTOS_ID}-poster`,
    kind: 'image',
    durationUs: 0,
  }
  const music: Asset = {
    id: `${NESTED_PHOTOS_ID}-music`,
    uri: input.musicUri,
    kind: 'audio',
    durationUs: NESTED_PHOTOS_DURATION_US,
    width: 0,
    height: 0,
  }
  const project: Project = {
    ...createProject({ id: NESTED_PHOTOS_ID, name: input.name, now: 0 }),
    canvas: { width: 1440, height: 1080, fps: 30 },
    assets: { [poster.id]: poster, [music.id]: music },
    clips: [
      photoClip('photo-1', poster.id, OPENING_US, []),
      ...SPOTS.map((spot, index) =>
        photoClip(
          `photo-${index + 2}`,
          poster.id,
          TURN_US,
          stepped((scale) => zoomedOut(spot, scale))
        )
      ),
    ],
    texts: [
      caption('left', input.words.left, 0.135),
      caption('right', input.words.right, 0.85),
    ],
    audioClips: [
      {
        id: 'music',
        assetId: music.id,
        startUs: 0,
        inUs: 0,
        outUs: NESTED_PHOTOS_DURATION_US,
        volume: 1,
        fadeInUs: 0,
        fadeOutUs: 0,
        track: 0,
      },
    ],
    audioTracks: [{ muted: false }],
  }
  return {
    version: TEMPLATE_VERSION,
    id: NESTED_PHOTOS_ID,
    name: input.name,
    createdAt: 0,
    project: nestPhotos(project),
  }
}

export const syncNestedPhotos = (project: Project): Project =>
  project.overlays.some((overlay) => overlay.id.startsWith(OVERLAY_PREFIX))
    ? nestPhotos(project)
    : project

const nestPhotos = (project: Project): Project => {
  const placed = layoutClips(project.clips)
  const inner = placed.slice(1).flatMap((clip, index) => {
    const spot = SPOTS[index]
    const photo = placed[index]
    if (!spot || !photo) return []
    return nested(
      project,
      `inner-${index + 1}`,
      photo,
      clip.startUs,
      (scale) => ({ center: centerAt(spot, scale), scale })
    )
  })
  const innermost = placed.slice(2).flatMap((clip, index) => {
    const spot = SPOTS[index + 1]
    const innerSpot = SPOTS[index]
    const photo = placed[index]
    if (!spot || !innerSpot || !photo) return []
    return nested(
      project,
      `innermost-${index + 1}`,
      photo,
      clip.startUs,
      (scale) => {
        const outer = centerAt(spot, scale)
        return {
          center: {
            x: outer.x + scale * (innerSpot.x - 0.5),
            y: outer.y + scale * (innerSpot.y - 0.5),
          },
          scale: scale * RESTING_SCALE,
        }
      }
    )
  })
  return {
    ...project,
    overlays: [
      ...project.overlays.filter(
        (overlay) => !overlay.id.startsWith(OVERLAY_PREFIX)
      ),
      ...inner,
      ...innermost,
    ],
  }
}

const nested = (
  project: Project,
  id: string,
  clip: Clip,
  startUs: number,
  frameAt: (scale: number) => { center: Point; scale: number }
): Overlay[] => {
  const asset = project.assets[clip.assetId]
  if (!asset) return []
  const { left, top, right, bottom } = clip.crop
  const width = 1 - left - right
  const height = 1 - top - bottom
  const keyframes = stepped((step) => {
    const frame = frameAt(step)
    return {
      ...CLIP_TRANSFORM,
      x: frame.center.x + (frame.scale * (0.5 - left - width / 2)) / width,
      y: frame.center.y + (frame.scale * (0.5 - top - height / 2)) / height,
      scale: clamp(frame.scale / width, 0.05, 4),
    }
  })
  const mask = frameMask(clip.crop)
  return [
    {
      id: `${OVERLAY_PREFIX}${id}`,
      assetId: asset.id,
      startUs,
      inUs: 0,
      outUs: TURN_US,
      transform: keyframes[0]?.transform ?? CLIP_TRANSFORM,
      keyframes,
      volume: 0,
      ...(mask && { mask }),
    },
  ]
}

const frameMask = (crop: Crop): Mask | null => {
  const across = maskSpan(crop.left, crop.right)
  const down = maskSpan(crop.top, crop.bottom)
  if (!across.cropped && !down.cropped) return null
  return normalizeMask({
    shape: 'rect',
    feather: 0,
    invert: false,
    x: across.center,
    y: down.center,
    width: across.size,
    height: down.size,
  })
}

const maskSpan = (before: number, after: number) => {
  const span = 1 - before - after
  return span > 0.999
    ? { cropped: false, center: 0.5, size: 2 }
    : {
        cropped: true,
        center: before + span / 2,
        size: span / MASK_RECT_SPAN,
      }
}

const stepped = (at: (scale: number) => Transform): Keyframe[] =>
  SCALES.map((scale, step) => ({
    offsetUs: Math.round((step * TURN_US) / STEPS_PER_TURN),
    transform: at(scale),
    easing: 'hold',
  }))

const centerAt = (spot: Point, scale: number): Point => {
  const travel = (scale - RESTING_SCALE) / (1 - RESTING_SCALE)
  return {
    x: spot.x + (0.5 - spot.x) * travel,
    y: spot.y + (0.5 - spot.y) * travel,
  }
}

const zoomedOut = (spot: Point, scale: number): Transform => {
  const center = centerAt(spot, scale)
  const zoom = scale / RESTING_SCALE
  return {
    ...CLIP_TRANSFORM,
    x: center.x + zoom * (0.5 - spot.x),
    y: center.y + zoom * (0.5 - spot.y),
    scale: zoom,
  }
}

const photoClip = (
  id: string,
  assetId: string,
  lengthUs: number,
  keyframes: Keyframe[]
): Clip => ({
  id,
  assetId,
  inUs: 0,
  outUs: lengthUs,
  volume: 0,
  filter: null,
  fadeInUs: 0,
  fadeOutUs: 0,
  speed: 1,
  reversed: null,
  ...CLIP_FRAMING,
  keyframes,
})

const caption = (id: string, text: string, x: number): TextOverlay => ({
  id,
  text,
  startUs: 0,
  endUs: NESTED_PHOTOS_DURATION_US,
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
