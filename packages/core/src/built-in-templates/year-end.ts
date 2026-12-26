import {
  type Asset,
  type Clip,
  CLIP_FRAMING,
  createProject,
  type Project,
} from '../project.ts'
import { type Template, TEMPLATE_VERSION } from '../template.ts'
import {
  DROP_SHOTS,
  FAREWELL_SHOTS,
  FIREWORKS_BEATS,
  HOPES_SHOTS,
  REWIND_SHOTS,
  type Shot,
  THANKS_SHOTS,
} from './year-end-shots.ts'
import { type YearEndWords, yearEndTexts } from './year-end-texts.ts'

export const YEAR_END_ID = 'built-in-year-end-2026'
export const YEAR_END_BEAT_US = 500_000

export const YEAR_END_FIREWORKS_ID = `${YEAR_END_ID}-fireworks`

const MEMORIES = [...REWIND_SHOTS, ...DROP_SHOTS, ...THANKS_SHOTS]
const AFTER_MIDNIGHT = [...HOPES_SHOTS, ...FAREWELL_SHOTS]
const FIREWORKS_US = FIREWORKS_BEATS * YEAR_END_BEAT_US

export const YEAR_END_CLOSING_SLOTS = FAREWELL_SHOTS.length
export const YEAR_END_SLOTS = MEMORIES.length + AFTER_MIDNIGHT.length
export const YEAR_END_DURATION_US =
  [...MEMORIES, ...AFTER_MIDNIGHT].reduce(
    (beats, shot) => beats + shot.beats,
    FIREWORKS_BEATS
  ) * YEAR_END_BEAT_US

export const yearEndTemplate = (input: {
  name: string
  words: YearEndWords
  poster: Pick<Asset, 'uri' | 'width' | 'height'>
  fireworksUri: string
  musicUri: string
}): Template => {
  const poster: Asset = {
    ...input.poster,
    id: `${YEAR_END_ID}-poster`,
    kind: 'image',
    durationUs: 0,
  }
  const fireworks: Asset = {
    id: YEAR_END_FIREWORKS_ID,
    uri: input.fireworksUri,
    kind: 'video',
    durationUs: FIREWORKS_US,
    width: 720,
    height: 1280,
  }
  const music: Asset = {
    id: `${YEAR_END_ID}-music-2`,
    uri: input.musicUri,
    kind: 'audio',
    durationUs: YEAR_END_DURATION_US,
    width: 0,
    height: 0,
  }
  const project: Project = {
    ...createProject({ id: YEAR_END_ID, name: input.name, now: 0 }),
    assets: {
      [poster.id]: poster,
      [fireworks.id]: fireworks,
      [music.id]: music,
    },
    clips: [
      ...MEMORIES.map((shot, index) => photoClip(shot, index, poster.id)),
      {
        ...STILL_CLIP,
        id: 'fireworks',
        assetId: fireworks.id,
        outUs: FIREWORKS_US,
      },
      ...AFTER_MIDNIGHT.map((shot, index) =>
        photoClip(shot, MEMORIES.length + index, poster.id)
      ),
    ],
    texts: yearEndTexts(input.words, '2026', YEAR_END_BEAT_US),
    audioClips: [
      {
        id: 'music',
        assetId: music.id,
        startUs: 0,
        inUs: 0,
        outUs: YEAR_END_DURATION_US,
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
    id: YEAR_END_ID,
    name: input.name,
    createdAt: 0,
    project,
  }
}

const STILL_CLIP = {
  inUs: 0,
  volume: 0,
  filter: null,
  filterIntensity: 1,
  fadeInUs: 0,
  fadeOutUs: 0,
  speed: 1,
  reversed: null,
  effect: null,
  ...CLIP_FRAMING,
} satisfies Partial<Clip>

const photoClip = (shot: Shot, index: number, assetId: string): Clip => {
  const lengthUs = shot.beats * YEAR_END_BEAT_US
  return {
    ...STILL_CLIP,
    id: `shot-${index + 1}`,
    assetId,
    outUs: lengthUs,
    filter: shot.filter?.kind ?? null,
    filterIntensity: shot.filter?.intensity ?? 1,
    effect: shot.effect ?? null,
    keyframes: shot.move(lengthUs),
  }
}
