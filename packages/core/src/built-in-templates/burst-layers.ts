import {
  CLIP_TRANSFORM,
  type Keyframe,
  type Overlay,
  type Project,
  type Transform,
} from '../project.ts'
import {
  isMarked,
  keepingAssets,
  type Scene,
  whole,
  withBackdrop,
} from './backdrop.ts'
import {
  FRAME_US,
  shotIds,
  type ShotPlan,
  type SlotShots,
  takenShots,
} from './slot-shots.ts'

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
export const BURST_BACKDROP = {
  id: `${PREFIX}backdrop`,
  prefix: PREFIX,
  lengthUs: BURST_US,
}
export const BURST_SHOTS: ShotPlan = {
  frames: () => 8,
  runs: 18,
  flashes: 40,
  framed: true,
}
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
const SHADED_FROM = 0.14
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

export const burstLayers = (project: Project) =>
  keepingAssets(project, BURST_BACKDROP, [
    BURST_SHADE,
    BURST_VIGNETTE,
    BURST_SHADOW,
    ...shotIds(takenShots(project, BURST_SHOTS)),
  ])

export const burstScene = (project: Project): Scene => {
  const slots = takenShots(project, BURST_SHOTS).filter(
    ({ runs }) => runs.length > 0
  )
  const cards = FAR_TO_NEAR.flatMap((flight) =>
    cardLayers(project, slots, flight)
  )
  return {
    project: withBurstBackdrop({
      ...project,
      overlays: [
        ...project.overlays.filter(({ id }) => id === BURST_BACKDROP.id),
        ...tint(project, BURST_SHADE, 0, FLASHES_AT),
        ...cards.map(({ layer }) => layer),
        ...CUTS.slice(0, -1).flatMap((cut, index) =>
          flash(slots, index, frameUs(cut), frameUs(CUTS[index + 1] ?? cut))
        ),
        ...tint(project, BURST_VIGNETTE, FLASHES_AT, BURST_US),
        ...project.overlays.filter(({ id }) => !id.startsWith(PREFIX)),
      ],
    }),
    runs: new Map(cards.map(({ layer, run }) => [layer.id, run])),
  }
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
) =>
  Array.from({ length: Math.ceil(LIFE_US / SWAP_EVERY_US) }, (_, index) => {
    const shownUs = flight.exitUs - (index + 1) * SWAP_EVERY_US
    const startUs = Math.max(shownUs, flight.exitUs - LIFE_US, 0)
    const endUs = Math.min(shownUs + SWAP_EVERY_US, FLASHES_AT)
    const turn = flight.index * SLOT_STRIDE + index
    const runs = slots[turn % slots.length]?.runs ?? []
    const run = (runs[Math.floor(turn / slots.length) % runs.length] ?? []).map(
      ({ id }) => id
    )
    const first = Math.min((startUs - shownUs) / FRAME_US, run.length - 1)
    const shown = run.slice(first)
    if (!shown[0] || endUs <= startUs) return []
    const id = `${flight.index + 1}-${index + 1}`
    return [
      ...(project.assets[BURST_SHADOW] &&
      placeAt(flight, startUs).scale > SHADED_FROM
        ? [{ layer: shadow(flight, id, startUs, endUs), run: [] }]
        : []),
      {
        layer: flying(flight, `card-${id}`, shown[0], startUs, endUs),
        run: shown,
      },
    ]
  }).flat()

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
