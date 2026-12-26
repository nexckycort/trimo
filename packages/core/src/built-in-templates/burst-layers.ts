import {
  CLIP_TRANSFORM,
  type Keyframe,
  type Overlay,
  type Project,
  type Transform,
} from '../project.ts'
import { backdropMark, isMarked, withBackdrop } from './backdrop.ts'
import { FRAME_US, type SlotShots, takenShots } from './burst-shots.ts'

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
export const BURST_SHADOW = `${PREFIX}shadow`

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
const PACE_US = 670_000
const EXIT_EVERY_US = 5 * FRAME_US
const FIRST_EXIT_US = 3 * FRAME_US
const LIFE_US = 9_500_000
const SWAP_EVERY_US = 8 * FRAME_US
const APPEAR_US = 600_000
const BRIGHT_AFTER_US = 4_500_000
const FAR_OPACITY = 0.35
const SMALLEST = 0.05
const SMALL = 0.14
const SHADOW_SIZE = 1.2
const SHADOW_DROP = 0.03
const SLOT_STRIDE = 5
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
  const taken = takenShots(project).flatMap((slot) => [
    ...slot.runs.flat(),
    ...slot.flashes,
  ])
  const kept = new Set([
    ...[BURST_SHADE, BURST_VIGNETTE, BURST_SHADOW].filter(
      (id) => project.assets[id]
    ),
    ...taken.map(({ id }) => id),
  ])
  return {
    ...project,
    overlays: [
      backdropMark(BURST_BACKDROP, backdrop.assetId),
      ...[...kept].map((assetId, index) =>
        whole(`${PREFIX}kept-${index + 1}`, assetId, 0, BURST_US)
      ),
      ...project.overlays.filter((overlay) => !overlay.id.startsWith(PREFIX)),
    ],
  }
}

export const withBurst = (project: Project): Project => {
  if (!isBurst(project)) return project
  const slots = takenShots(project).filter(({ runs }) => runs.length > 0)
  return withBurstBackdrop({
    ...project,
    overlays: [
      ...project.overlays.filter(({ id }) => id === BURST_BACKDROP.id),
      ...tint(project, BURST_SHADE, 0, FLASHES_AT),
      ...FAR_TO_NEAR.flatMap((flight) => cardLayers(project, slots, flight)),
      ...CUTS.slice(0, -1).flatMap((cut, index) =>
        flash(slots, index, frameUs(cut), frameUs(CUTS[index + 1] ?? cut))
      ),
      ...tint(project, BURST_VIGNETTE, FLASHES_AT, BURST_US),
      ...project.overlays.filter(({ id }) => !id.startsWith(PREFIX)),
    ],
  })
}

const withBurstBackdrop = (project: Project) =>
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

const whole = (
  id: string,
  assetId: string,
  startUs: number,
  endUs: number
): Overlay => ({
  id,
  assetId,
  startUs,
  inUs: 0,
  outUs: endUs - startUs,
  transform: CLIP_TRANSFORM,
  keyframes: [],
  volume: 0,
})

const tint = (
  project: Project,
  assetId: string,
  startUs: number,
  endUs: number
) => (project.assets[assetId] ? [whole(assetId, assetId, startUs, endUs)] : [])

const flash = (
  slots: readonly SlotShots[],
  index: number,
  startUs: number,
  endUs: number
) => {
  const flashes = slots[index % slots.length]?.flashes ?? []
  const shot = flashes[Math.floor(index / slots.length) % flashes.length]
  return shot
    ? [whole(`${PREFIX}flash-${index + 1}`, shot.id, startUs, endUs)]
    : []
}

const cardLayers = (
  project: Project,
  slots: readonly SlotShots[],
  flight: Flight
): Overlay[] =>
  Array.from({ length: Math.ceil(LIFE_US / SWAP_EVERY_US) }, (_, index) => {
    const shownUs = flight.exitUs - (index + 1) * SWAP_EVERY_US
    const startUs = Math.max(shownUs, flight.exitUs - LIFE_US, 0)
    const endUs = Math.min(shownUs + SWAP_EVERY_US, FLASHES_AT)
    const turn = flight.index * SLOT_STRIDE + index
    const runs = slots[turn % slots.length]?.runs ?? []
    const run = runs[Math.floor(turn / slots.length) % runs.length]
    if (!run || endUs <= startUs) return []
    const id = `${flight.index + 1}-${index + 1}`
    const large = placeAt(flight, startUs).scale > SMALL
    return [
      ...(large && project.assets[BURST_SHADOW]
        ? [shadow(flight, id, startUs, endUs)]
        : []),
      ...frames(startUs, endUs, run.length === 1 ? 0 : large ? 1 : 2).map(
        ([fromUs, toUs]) =>
          flying(
            flight,
            `card-${id}-${fromUs}`,
            run[
              Math.min(
                Math.round((fromUs - shownUs) / FRAME_US),
                run.length - 1
              )
            ]?.id ?? '',
            fromUs,
            toUs
          )
      ),
    ]
  }).flat()

const frames = (
  startUs: number,
  endUs: number,
  step: number
): (readonly [number, number])[] =>
  step === 0
    ? [[startUs, endUs]]
    : Array.from(
        { length: Math.ceil((endUs - startUs) / (step * FRAME_US)) },
        (_, index) => {
          const fromUs = startUs + index * step * FRAME_US
          return [fromUs, Math.min(fromUs + step * FRAME_US, endUs)]
        }
      )

const shadow = (
  flight: Flight,
  id: string,
  startUs: number,
  endUs: number
): Overlay => {
  const layer = flying(flight, `shadow-${id}`, BURST_SHADOW, startUs, endUs)
  return {
    ...layer,
    transform: under(layer.transform),
    keyframes: layer.keyframes.map((keyframe) => ({
      ...keyframe,
      transform: under(keyframe.transform),
    })),
  }
}

const under = (transform: Transform) => ({
  ...transform,
  y: transform.y + transform.scale * SHADOW_DROP,
  scale: transform.scale * SHADOW_SIZE,
})

const flying = (
  flight: Flight,
  id: string,
  assetId: string,
  startUs: number,
  endUs: number
): Overlay => {
  const steps = Math.ceil((endUs - startUs) / (4 * FRAME_US))
  const keyframes = Array.from({ length: steps + 1 }, (_, step): Keyframe => {
    const offsetUs = Math.round(((endUs - startUs) * step) / steps)
    return {
      offsetUs,
      easing: 'linear',
      transform: placeAt(flight, startUs + offsetUs),
    }
  })
  return {
    ...whole(`${PREFIX}${id}`, assetId, startUs, endUs),
    transform: keyframes[0]?.transform ?? CLIP_TRANSFORM,
    keyframes,
  }
}

const placeAt = ({ card, exitUs }: Flight, timeUs: number): Transform => {
  const depth = 1 + (exitUs - timeUs) / (PACE_US / card.near)
  const past = exitOf(card)
  return {
    x: rounded(CENTER.x + past.x / depth),
    y: rounded(CENTER.y + past.y / depth),
    scale: rounded(Math.max(card.near / depth, SMALLEST)),
    rotation: card.tilt,
    opacity: rounded(glowAt(timeUs - exitUs + LIFE_US)),
  }
}

const rounded = (value: number) => Math.round(value * 10_000) / 10_000

const glowAt = (ageUs: number) =>
  ageUs < APPEAR_US
    ? (FAR_OPACITY * ageUs) / APPEAR_US
    : Math.min(
        1,
        FAR_OPACITY +
          ((1 - FAR_OPACITY) * (ageUs - APPEAR_US)) /
            (BRIGHT_AFTER_US - APPEAR_US)
      )

const exitOf = ({ side, along, near }: Card) =>
  ({
    left: { x: -CENTER.x - near / 2, y: along },
    right: { x: CENTER.x + near / 2, y: along },
    top: { x: along, y: -CENTER.y - near / 2 },
    bottom: { x: along, y: CENTER.y + near / 2 },
  })[side]
