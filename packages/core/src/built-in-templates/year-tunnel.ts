import {
  type Asset,
  createProject,
  type Project,
  type TextOverlay,
} from '../project.ts'
import { type Template, TEMPLATE_VERSION } from '../template.ts'
import { clamp } from '../timeline.ts'
import { backdropMark, evenSlots, type Picture, picture } from './backdrop.ts'
import { setTemplateMusic, type Song, songAsset } from './template-music.ts'
import {
  roomPoint,
  roomScaleAt,
  roomTimes,
  TUNNEL_BACKDROP,
  TUNNEL_US,
  TUNNEL_WHITES,
  tunnelLayers,
  tunnelWhiteId,
} from './tunnel-layers.ts'

export const YEAR_TUNNEL_ID = 'built-in-year-tunnel-2026'
export const MIN_TUNNEL_PICKS = 7
export const MAX_TUNNEL_PICKS = 20
const SAMPLE_PICKS = 12
const ROOM_ID = `${YEAR_TUNNEL_ID}-room`

const YEAR = { x: 0.486, y: 0.327 }
const YEAR_SIZE = 0.092
const DIGIT_WIDTH = 0.667
const YEAR_HIDES_US = 1_050_000
const YEAR_RETURNS_US = 10_100_000
const ROLL_US = 12_050_000
const ROLL_LENGTH_US = 420_000
const ROLL_OVERLAP_US = 220_000
const NOTE_US = 12_800_000
const NOTE_DROP = 0.062
const NOTE_SIZE = 0.03
const FADE_US = 300_000

export type TunnelWhites = Record<(typeof TUNNEL_WHITES)[number], Picture>

export const yearTunnelTemplate = (input: {
  name: string
  note: string
  room: Picture
  whites: TunnelWhites
  song: Song
}): Template => {
  const room = picture(ROOM_ID, input.room)
  const project: Project = {
    ...createProject({ id: YEAR_TUNNEL_ID, name: input.name, now: 0 }),
    canvas: { width: 1920, height: 1080, fps: 30 },
    assets: Object.fromEntries(
      [room, ...tunnelWhites(input.whites)].map((asset) => [asset.id, asset])
    ),
    texts: yearTexts(input.note),
    overlays: [backdropMark(TUNNEL_BACKDROP, room.id)],
  }
  return {
    version: TEMPLATE_VERSION,
    id: YEAR_TUNNEL_ID,
    name: input.name,
    createdAt: 0,
    project: setTemplateMusic(
      withSlots(project, room.id, SAMPLE_PICKS),
      songAsset(`${YEAR_TUNNEL_ID}-music-1`, input.song)
    ),
  }
}

export const tunnelWhites = (whites: TunnelWhites): Asset[] =>
  TUNNEL_WHITES.map((shape) => picture(tunnelWhiteId(shape), whites[shape]))

export const yearTunnelFor = (template: Template, count: number): Template => {
  const room = template.project.overlays.find(
    ({ id }) => id === TUNNEL_BACKDROP.id
  )
  if (!room || count === 0) return template
  return {
    ...template,
    project: withSlots(
      template.project,
      room.assetId,
      clamp(count, MIN_TUNNEL_PICKS, MAX_TUNNEL_PICKS)
    ),
  }
}

const withSlots = (project: Project, assetId: string, count: number) =>
  tunnelLayers({ ...project, clips: evenSlots(assetId, count, TUNNEL_US) })

const none = { kind: 'none', durationUs: 400_000 } as const
const fade = { kind: 'fade', durationUs: FADE_US } as const
const roll = { kind: 'slideUp', durationUs: ROLL_LENGTH_US } as const

const yearTexts = (note: string): TextOverlay[] => {
  const pair = (YEAR_SIZE * DIGIT_WIDTH * 9) / 16
  const century = { x: YEAR.x - pair, y: YEAR.y }
  const decade = { x: YEAR.x + pair, y: YEAR.y }
  return [
    onWall('year', '2026', YEAR, [0, YEAR_HIDES_US], { animOut: fade }),
    onWall('century', '20', century, [YEAR_RETURNS_US, TUNNEL_US], {
      animIn: fade,
    }),
    onWall(
      'old-year',
      '26',
      decade,
      [YEAR_RETURNS_US, ROLL_US + ROLL_OVERLAP_US],
      { animIn: fade, animOut: roll }
    ),
    onWall('new-year', '27', decade, [ROLL_US, TUNNEL_US], { animIn: roll }),
    onWall(
      'note',
      note,
      { x: YEAR.x, y: YEAR.y + NOTE_DROP },
      [NOTE_US, TUNNEL_US],
      { animIn: fade, size: NOTE_SIZE }
    ),
  ]
}

const onWall = (
  id: string,
  text: string,
  point: { x: number; y: number },
  [startUs, endUs]: readonly [number, number],
  look: Partial<TextOverlay>
): TextOverlay => {
  const size = look.size ?? YEAR_SIZE
  return {
    id,
    text,
    startUs,
    endUs,
    color: '#ffffff',
    background: false,
    font: 'ArchivoBlack-Regular',
    align: 'center',
    stroke: null,
    shadow: true,
    animIn: none,
    animOut: none,
    ...look,
    ...roomPoint(point, startUs),
    size: size * roomScaleAt(startUs),
    keyframes: roomTimes(startUs, endUs).map((timeUs) => ({
      offsetUs: timeUs - startUs,
      ...roomPoint(point, timeUs),
      size: size * roomScaleAt(timeUs),
      easing: 'linear' as const,
    })),
  }
}
