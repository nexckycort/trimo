import {
  type Asset,
  CLIP_TRANSFORM,
  type Keyframe,
  type Overlay,
  type Project,
  type Transform,
} from '../project.ts'
import { clamp } from '../timeline.ts'
import { backdropMark, isMarked, withBackdrop } from './backdrop.ts'
import { stillIdOf } from './nested-layers.ts'

type Side = 'left' | 'right' | 'top' | 'bottom'
type Card = {
  side: Side
  along: number
  near: number
  tilt: number
}
type Flight = { card: Card; index: number; exitUs: number }

const PREFIX = 'burst-'
export const BURST_US = 14_000_000
export const BURST_BACKDROP = { id: `${PREFIX}backdrop`, lengthUs: BURST_US }
export const BURST_SHADE = `${PREFIX}shade`
export const BURST_VIGNETTE = `${PREFIX}vignette`

const FPS = 30
const FRAME_LEAD = 0.3
const LAST_FRAME = 420
export const FIRST_CUT = 203
const STEADY_CUTS_FROM = 207
const FRAMES_PER_CUT = 2.5

export const frameUs = (frame: number) =>
  frame >= LAST_FRAME
    ? BURST_US
    : Math.round(((frame - FRAME_LEAD) / FPS) * 1_000_000)

const FLASHES_AT = frameUs(FIRST_CUT)
const CUTS: readonly number[] = [
  FIRST_CUT,
  ...Array.from(
    { length: Math.ceil((LAST_FRAME - STEADY_CUTS_FROM) / FRAMES_PER_CUT) },
    (_, index) => Math.floor(STEADY_CUTS_FROM + index * FRAMES_PER_CUT)
  ),
  LAST_FRAME,
]

const CENTER = { x: 0.5, y: 0.5 }
const WIDE = 16 / 9
const PACE_US = 670_000
const EXIT_EVERY_US = 560_000
const FIRST_EXIT_US = 260_000
const LIFE_US = 9_500_000
const SWAP_EVERY_US = 780_000
const APPEAR_US = 600_000
const BRIGHT_AFTER_US = 4_500_000
const FAR_OPACITY = 0.35
const SMALLEST = 0.05
const LARGEST = 4
const SAMPLE_US = 400_000
const SLOT_STRIDE = 7
const BACKDROP_ZOOM = 1.35

const CARDS: readonly Card[] = [
  { side: 'top', along: -0.36, near: 0.3, tilt: 5 },
  { side: 'right', along: -0.26, near: 0.22, tilt: -7 },
  { side: 'bottom', along: 0.24, near: 0.4, tilt: 6 },
  { side: 'left', along: 0.3, near: 0.36, tilt: 3 },
  { side: 'left', along: -0.14, near: 0.16, tilt: 4 },
  { side: 'right', along: 0.12, near: 0.3, tilt: 8 },
  { side: 'top', along: 0.26, near: 0.24, tilt: -8 },
  { side: 'bottom', along: -0.08, near: 0.22, tilt: 5 },
  { side: 'left', along: 0.12, near: 0.24, tilt: 2 },
  { side: 'top', along: -0.12, near: 0.16, tilt: -4 },
  { side: 'right', along: -0.04, near: 0.17, tilt: -5 },
  { side: 'left', along: -0.34, near: 0.22, tilt: 6 },
  { side: 'bottom', along: 0.36, near: 0.28, tilt: 9 },
  { side: 'top', along: 0.1, near: 0.32, tilt: -6 },
]

const FLIGHTS: readonly Flight[] = Array.from(
  {
    length: Math.floor((FLASHES_AT + LIFE_US - FIRST_EXIT_US) / EXIT_EVERY_US),
  },
  (_, index) => ({
    card: CARDS[index % CARDS.length] ?? {
      side: 'left',
      along: 0,
      near: 0.2,
      tilt: 0,
    },
    index,
    exitUs: FIRST_EXIT_US + index * EXIT_EVERY_US,
  })
)

const FAR_TO_NEAR = [...FLIGHTS].sort((a, b) => b.exitUs - a.exitUs)

export const isBurst = (project: Project) =>
  isMarked(project, BURST_BACKDROP.id)

export const burstLayers = (project: Project): Project => {
  const backdrop = project.clips[0]
  if (!backdrop || !isBurst(project)) return project
  return {
    ...project,
    overlays: [
      backdropMark(BURST_BACKDROP, backdrop.assetId),
      ...tint(project, BURST_SHADE, 0, FLASHES_AT),
      ...FAR_TO_NEAR.flatMap((flight) => cardLayers(project, flight)),
      ...CUTS.slice(0, -1).flatMap((cut, index) =>
        flash(project, index, frameUs(cut), frameUs(CUTS[index + 1] ?? cut))
      ),
      ...tint(project, BURST_VIGNETTE, FLASHES_AT, BURST_US),
      ...project.overlays.filter((overlay) => !overlay.id.startsWith(PREFIX)),
    ],
  }
}

export const withBurstBackdrop = (project: Project) =>
  withBackdrop(project, {
    ...BURST_BACKDROP,
    keyframes: (fromUs, toUs) =>
      [
        fromUs,
        ...(fromUs < FLASHES_AT && FLASHES_AT < toUs ? [FLASHES_AT] : []),
        toUs,
      ].map((timeUs) => ({
        offsetUs: timeUs - fromUs,
        easing: 'linear',
        transform: {
          ...CLIP_TRANSFORM,
          scale: 1 + (BACKDROP_ZOOM - 1) * Math.min(1, timeUs / FLASHES_AT),
        },
      })),
  })

const tint = (
  project: Project,
  assetId: string,
  startUs: number,
  endUs: number
): Overlay[] =>
  project.assets[assetId]
    ? [
        {
          id: assetId,
          assetId,
          startUs,
          inUs: 0,
          outUs: endUs - startUs,
          transform: CLIP_TRANSFORM,
          keyframes: [],
          volume: 0,
        },
      ]
    : []

const stillOf = (project: Project, index: number) => {
  const clip = project.clips[1 + (index % (project.clips.length - 1))]
  const asset =
    clip &&
    (project.assets[stillIdOf(clip.assetId)] ?? project.assets[clip.assetId])
  return clip && asset ? { clip, asset } : undefined
}

const flash = (
  project: Project,
  index: number,
  startUs: number,
  endUs: number
): Overlay[] => {
  const shown = stillOf(project, index)
  if (!shown) return []
  const { left, top, right, bottom } = shown.clip.crop
  const width = 1 - left - right
  const height = 1 - top - bottom
  return [
    {
      id: `${PREFIX}flash-${index + 1}`,
      assetId: shown.asset.id,
      startUs,
      inUs: 0,
      outUs: endUs - startUs,
      transform: {
        ...CLIP_TRANSFORM,
        x: 0.5 + (0.5 - left - width / 2) / width,
        y: 0.5 + (0.5 - top - height / 2) / height,
        scale: clamp(1 / width, SMALLEST, LARGEST),
      },
      keyframes: [],
      volume: 0,
    },
  ]
}

const cardLayers = (project: Project, flight: Flight): Overlay[] => {
  const bornUs = flight.exitUs - LIFE_US
  return Array.from(
    { length: Math.ceil(LIFE_US / SWAP_EVERY_US) },
    (_, index) => {
      const endUs = Math.min(flight.exitUs - index * SWAP_EVERY_US, FLASHES_AT)
      const startUs = Math.max(
        flight.exitUs - (index + 1) * SWAP_EVERY_US,
        bornUs,
        0
      )
      const shown = stillOf(project, flight.index * SLOT_STRIDE + index)
      return shown && endUs > startUs
        ? [flying(flight, shown.asset, index, startUs, endUs)]
        : []
    }
  ).flat()
}

const flying = (
  flight: Flight,
  asset: Asset,
  index: number,
  startUs: number,
  endUs: number
): Overlay => {
  const steps = Math.ceil((endUs - startUs) / SAMPLE_US)
  const keyframes = Array.from({ length: steps + 1 }, (_, step): Keyframe => {
    const offsetUs = Math.round(((endUs - startUs) * step) / steps)
    return {
      offsetUs,
      easing: 'linear',
      transform: placeAt(flight, asset, startUs + offsetUs),
    }
  })
  return {
    id: `${PREFIX}card-${flight.index + 1}-${index + 1}`,
    assetId: asset.id,
    startUs,
    inUs: 0,
    outUs: endUs - startUs,
    transform: keyframes[0]?.transform ?? CLIP_TRANSFORM,
    keyframes,
    volume: 0,
  }
}

const placeAt = (
  { card, exitUs }: Flight,
  asset: Asset,
  timeUs: number
): Transform => {
  const depth = 1 + (exitUs - timeUs) / (PACE_US / card.near)
  const aspect =
    asset.width > 0 && asset.height > 0 ? asset.width / asset.height : WIDE
  const width = card.near * Math.sqrt(aspect / WIDE)
  const past = exitOf(card, width, (width / aspect) * WIDE)
  return {
    x: CENTER.x + past.x / depth,
    y: CENTER.y + past.y / depth,
    scale: Math.max(width / depth, SMALLEST),
    rotation: card.tilt,
    opacity: glowAt(timeUs - exitUs + LIFE_US),
  }
}

const glowAt = (ageUs: number) =>
  ageUs < APPEAR_US
    ? (FAR_OPACITY * ageUs) / APPEAR_US
    : Math.min(
        1,
        FAR_OPACITY +
          ((1 - FAR_OPACITY) * (ageUs - APPEAR_US)) /
            (BRIGHT_AFTER_US - APPEAR_US)
      )

const exitOf = ({ side, along }: Card, width: number, height: number) =>
  ({
    left: { x: -CENTER.x - width / 2, y: along },
    right: { x: CENTER.x + width / 2, y: along },
    top: { x: along, y: -CENTER.y - height / 2 },
    bottom: { x: along, y: CENTER.y + height / 2 },
  })[side]
