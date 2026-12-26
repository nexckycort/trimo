import {
  type Asset,
  type Clip,
  CLIP_TRANSFORM,
  type Keyframe,
  type Overlay,
  type Project,
  type Transform,
} from '../project.ts'
import {
  isMarked,
  keepingAssets,
  playsOf,
  type Scene,
  withBackdrop,
} from './backdrop.ts'
import { stillIdOf } from './nested-layers.ts'
import {
  FRAME_US,
  shotIds,
  type ShotPlan,
  type SlotShots,
  takenShots,
} from './slot-shots.ts'

type Side = 'left' | 'right' | 'top' | 'bottom'
type Card = { side: Side; along: number }
type Flight = {
  card: Card
  appearUs: number
  exitUs: number
  slot: number
}

export const TUNNEL_PREFIX = 'tunnel-'
export const TUNNEL_US = 14_000_000
export const TUNNEL_BACKDROP = {
  id: `${TUNNEL_PREFIX}backdrop`,
  prefix: TUNNEL_PREFIX,
  lengthUs: TUNNEL_US,
}
const MOST_FRAMES = 228
export const TUNNEL_SHOTS: ShotPlan = {
  frames: (slots) => Math.min(24, Math.floor(MOST_FRAMES / slots)),
  runs: 1,
  flashes: 0,
  framed: false,
}
export const TUNNEL_WHITES = ['wide', 'tall', 'square'] as const
export const tunnelWhiteId = (shape: (typeof TUNNEL_WHITES)[number]) =>
  `${TUNNEL_PREFIX}white-${shape}`

const VANISHING = { x: 0.476, y: 0.457 }
const SECOND_US = 1_000_000
const FIRST_EXIT_US = 600_000
const EXIT_EVERY_US = 318_000
const FIRST_APPEAR_US = 80_000
const APPEAR_EVERY_US = 100_000
const FARTHEST_US = 6_000_000
const WHITE_US = 125_000
const REVEAL_US = 85_000
const SWAPPING_US = 3_600_000
const SWAP_AT = 0.4
const TURN_SHIFT = 5
const LIVE_US = 1_700_000
const SHORTEST_LIVE_US = 1_100_000
const NEAR_SIZE = 0.5
const WIDE = 16 / 9
const SMALLEST = 0.05
const PATH_US = [
  5_000_000, 4_000_000, 3_200_000, 2_500_000, 2_000_000, 1_500_000, 1_100_000,
  800_000, 500_000, 250_000,
]

const ROOM_RATE = 0.042
const ROOM_SETTLES_US = 12_400_000
const ROOM_CLOSES_AT = 2.17

const TURN: readonly Card[] = [
  { side: 'left', along: -0.22 },
  { side: 'bottom', along: 0.3 },
  { side: 'right', along: -0.2 },
  { side: 'bottom', along: -0.28 },
  { side: 'top', along: -0.34 },
  { side: 'right', along: 0.24 },
  { side: 'left', along: 0.2 },
  { side: 'top', along: 0.3 },
  { side: 'bottom', along: 0.02 },
  { side: 'left', along: -0.3 },
  { side: 'top', along: -0.04 },
  { side: 'right', along: 0.04 },
]
const LAST_CARDS: readonly Card[] = [
  { side: 'bottom', along: 0.26 },
  { side: 'right', along: 0.24 },
  { side: 'left', along: 0.2 },
  { side: 'right', along: -0.1 },
]
const CARDS: readonly Card[] = [
  ...TURN,
  ...TURN,
  ...TURN.slice(0, 10),
  ...LAST_CARDS,
]

export const isTunnel = (project: Project) =>
  isMarked(project, TUNNEL_BACKDROP.id)

export const tunnelLayers = (project: Project) =>
  keepingAssets(project, TUNNEL_BACKDROP, [
    ...TUNNEL_WHITES.map(tunnelWhiteId),
    ...project.clips.slice(1).map(({ assetId }) => stillIdOf(assetId)),
    ...shotIds(takenShots(project, TUNNEL_SHOTS)),
  ])

export const tunnelScene = (project: Project): Scene => {
  const backdrop = project.clips[0]
  const flights = flightsOf(project.clips.length - 1)
  const lanes =
    backdrop && project.assets[backdrop.assetId]?.kind === 'video'
      ? [0]
      : [0, 1]
  const lives = livesOf(project, flights, lanes)
  const slots = takenShots(project, TUNNEL_SHOTS)
  const cards = [...flights]
    .reverse()
    .flatMap((flight) =>
      cardLayers(
        project,
        slots,
        flight,
        lives.find((live) => live.flight === flight)?.startUs ?? flight.exitUs
      )
    )
  return {
    project: withBackdrop(
      {
        ...project,
        overlays: [
          ...project.overlays.filter(({ id }) => id === TUNNEL_BACKDROP.id),
          ...lanes.flatMap((lane) =>
            lives.filter((live) => live.lane === lane).flatMap(videoLayers)
          ),
          ...cards.map(({ layer }) => layer),
          ...project.overlays.filter(({ id }) => !id.startsWith(TUNNEL_PREFIX)),
        ],
      },
      { ...TUNNEL_BACKDROP, keyframes: roomKeyframes }
    ),
    runs: new Map(cards.map(({ layer, run }) => [layer.id, run])),
  }
}

export const roomScaleAt = (timeUs: number) => {
  if (timeUs <= ROOM_SETTLES_US) return approachAt(timeUs)
  const settled = approachAt(ROOM_SETTLES_US)
  const left = (TUNNEL_US - timeUs) / (TUNNEL_US - ROOM_SETTLES_US)
  return ROOM_CLOSES_AT - (ROOM_CLOSES_AT - settled) * left ** 2
}

const approachAt = (timeUs: number) =>
  1 / (1 - (ROOM_RATE * timeUs) / SECOND_US)

export const roomPoint = (point: { x: number; y: number }, timeUs: number) => {
  const scale = roomScaleAt(timeUs)
  return {
    x: VANISHING.x + (point.x - VANISHING.x) * scale,
    y: VANISHING.y + (point.y - VANISHING.y) * scale,
  }
}

export const roomTimes = (startUs: number, endUs: number) => {
  const everyUs = SECOND_US / 2
  const between = Array.from(
    { length: Math.ceil(TUNNEL_US / everyUs) },
    (_, index) => index * everyUs
  ).filter((timeUs) => timeUs > startUs && timeUs < endUs)
  return [startUs, ...between, endUs]
}

const roomKeyframes = (fromUs: number, toUs: number) =>
  roomTimes(fromUs, toUs).map((timeUs): Keyframe => ({
    offsetUs: timeUs - fromUs,
    easing: 'linear',
    transform: {
      ...CLIP_TRANSFORM,
      ...roomPoint({ x: 0.5, y: 0.5 }, timeUs),
      scale: roomScaleAt(timeUs),
    },
  }))

const flightsOf = (cards: number): Flight[] =>
  CARDS.map((card, index) => {
    const exitUs = FIRST_EXIT_US + index * EXIT_EVERY_US
    return {
      card,
      exitUs,
      appearUs: Math.max(
        exitUs - FARTHEST_US,
        FIRST_APPEAR_US + index * APPEAR_EVERY_US
      ),
      slot:
        1 + ((index + Math.floor(index / TURN.length) * TURN_SHIFT) % cards),
    }
  })

type Live = {
  flight: Flight
  clip: Clip
  asset: Asset
  lane: number
  startUs: number
}

const livesOf = (
  project: Project,
  flights: readonly Flight[],
  lanes: readonly number[]
) =>
  flights.reduce<Live[]>((lives, flight) => {
    const clip = project.clips[flight.slot]
    const asset = clip && project.assets[clip.assetId]
    if (!clip || asset?.kind !== 'video') return lives
    const freeUs = lanes.map(
      (lane) => lives.findLast((live) => live.lane === lane)?.flight.exitUs ?? 0
    )
    const firstUs = Math.min(...freeUs)
    const startUs = Math.max(
      firstUs,
      flight.exitUs - LIVE_US,
      flight.appearUs + WHITE_US + REVEAL_US
    )
    return flight.exitUs - startUs < SHORTEST_LIVE_US
      ? lives
      : lives.concat({
          flight,
          clip,
          asset,
          lane: freeUs.indexOf(firstUs),
          startUs,
        })
  }, [])

const videoLayers = ({ flight, clip, asset, startUs }: Live): Overlay[] =>
  playsOf(asset, clip.inUs, startUs, flight.exitUs).map((play, index) => ({
    ...flying(flight, asset, play.fromUs, play.toUs),
    id: `${TUNNEL_PREFIX}video-${flight.exitUs}-${index + 1}`,
    inUs: play.inUs,
    outUs: play.inUs + play.toUs - play.fromUs,
    volume: clip.volume,
  }))

const cardLayers = (
  project: Project,
  slots: readonly SlotShots[],
  flight: Flight,
  endUs: number
) => {
  const own = pictureOf(project, slots, flight.slot)
  if (!own) return []
  const lifeUs = flight.exitUs - flight.appearUs
  const cards = project.clips.length - 1
  const other =
    lifeUs > SWAPPING_US
      ? pictureOf(
          project,
          slots,
          1 + ((flight.slot - 1 + Math.ceil(cards / 2)) % cards)
        )
      : undefined
  const first = other ?? own
  const shownUs = flight.appearUs + WHITE_US
  const swapUs = other ? flight.appearUs + Math.round(lifeUs * SWAP_AT) : endUs
  const white = project.assets[tunnelWhiteId(shapeOf(first.asset))]
  const card = (name: string, shown: Shown, fromUs: number, toUs: number) => ({
    layer: {
      ...flying(flight, shown.asset, fromUs, toUs),
      id: `${TUNNEL_PREFIX}${name}-${flight.exitUs}`,
    },
    run: backAndForth(shown.run, toUs - fromUs),
  })
  const revealed = card('still', first, shownUs, swapUs)
  return [
    ...(white
      ? [
          card(
            'white',
            { asset: white, run: [] },
            flight.appearUs,
            shownUs + REVEAL_US
          ),
        ]
      : []),
    {
      ...revealed,
      layer: {
        ...revealed.layer,
        keyframes: fadingIn(flight, first.asset, revealed.layer),
      },
    },
    ...(other ? [card('swap', own, swapUs, endUs)] : []),
  ]
}

const backAndForth = (run: readonly string[], lengthUs: number) => {
  if (run.length < 2) return run
  const cycle = [...run, ...run.slice(1, -1).reverse()]
  const count = Math.ceil(lengthUs / FRAME_US)
  return Array.from({ length: count }, (_, index) =>
    cycle.slice((count - 1 - index) % cycle.length).slice(0, 1)
  ).flat()
}

type Shown = { asset: Asset; run: readonly string[] }

const pictureOf = (
  project: Project,
  slots: readonly SlotShots[],
  slot: number
): Shown | undefined => {
  const clip = project.clips[slot]
  const run = (slots[slot - 1]?.runs[0] ?? []).map(({ id }) => id)
  const asset =
    clip &&
    [run[0] ?? '', stillIdOf(clip.assetId), clip.assetId]
      .map((id) => project.assets[id])
      .find((candidate) => candidate?.kind === 'image')
  return asset && { asset, run }
}

const shapeOf = (asset: Asset) => {
  const aspect = aspectOf(asset)
  if (aspect > 1.2) return 'wide'
  return aspect < 0.84 ? 'tall' : 'square'
}

const aspectOf = (asset: Asset) =>
  asset.width > 0 && asset.height > 0 ? asset.width / asset.height : WIDE

const flying = (
  flight: Flight,
  asset: Asset,
  fromUs: number,
  toUs: number
): Overlay => {
  const times = [
    fromUs,
    ...PATH_US.map((leftUs) => flight.exitUs - leftUs).filter(
      (timeUs) => timeUs > fromUs && timeUs < toUs
    ),
    toUs,
  ]
  const keyframes = times.map((timeUs): Keyframe => ({
    offsetUs: timeUs - fromUs,
    easing: 'linear',
    transform: placeAt(flight, asset, timeUs),
  }))
  return {
    id: '',
    assetId: asset.id,
    startUs: fromUs,
    inUs: 0,
    outUs: toUs - fromUs,
    transform: keyframes[0]?.transform ?? CLIP_TRANSFORM,
    keyframes,
    volume: 0,
  }
}

const fadingIn = (
  flight: Flight,
  asset: Asset,
  { startUs, keyframes }: Overlay
): Keyframe[] => [
  {
    offsetUs: 0,
    easing: 'linear',
    transform: { ...placeAt(flight, asset, startUs), opacity: 0 },
  },
  {
    offsetUs: REVEAL_US,
    easing: 'linear',
    transform: placeAt(flight, asset, startUs + REVEAL_US),
  },
  ...keyframes.filter((keyframe) => keyframe.offsetUs > REVEAL_US),
]

const placeAt = (
  { card, exitUs }: Flight,
  asset: Asset,
  timeUs: number
): Transform => {
  const depth = 1 + (exitUs - timeUs) / SECOND_US
  const aspect = aspectOf(asset)
  const width = NEAR_SIZE * Math.sqrt(aspect / WIDE)
  const past = exitOf(card, width, (width / aspect) * WIDE)
  return {
    ...CLIP_TRANSFORM,
    x: VANISHING.x + past.x / depth,
    y: VANISHING.y + past.y / depth,
    scale: Math.max(width / depth, SMALLEST),
  }
}

const exitOf = ({ side, along }: Card, width: number, height: number) =>
  ({
    left: { x: -VANISHING.x - width / 2, y: along },
    right: { x: 1 - VANISHING.x + width / 2, y: along },
    top: { x: along, y: -VANISHING.y - height / 2 },
    bottom: { x: along, y: 1 - VANISHING.y + height / 2 },
  })[side]
