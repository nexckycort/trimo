import {
  type Asset,
  CLIP_FRAMING,
  createProject,
  type Project,
} from '../project.ts'
import { type Template, TEMPLATE_VERSION } from '../template.ts'
import {
  COUNTDOWN_SHOTS,
  DROP_SHOTS,
  MIDNIGHT_SHOTS,
  REWIND_SHOTS,
  THANKS_SHOTS,
} from './year-end-shots.ts'
import { type YearEndWords, yearEndTexts } from './year-end-texts.ts'

export const YEAR_END_ID = 'built-in-year-end-2026'
export const YEAR_END_BEAT_US = 500_000

const SHOTS = [
  ...REWIND_SHOTS,
  ...DROP_SHOTS,
  ...THANKS_SHOTS,
  ...COUNTDOWN_SHOTS,
  ...MIDNIGHT_SHOTS,
]

export const YEAR_END_SLOTS = SHOTS.length
export const YEAR_END_DURATION_US =
  SHOTS.reduce((beats, shot) => beats + shot.beats, 0) * YEAR_END_BEAT_US

export const yearEndTemplate = (input: {
  name: string
  words: YearEndWords
  poster: Pick<Asset, 'uri' | 'width' | 'height'>
  musicUri: string
}): Template => {
  const poster: Asset = {
    ...input.poster,
    id: `${YEAR_END_ID}-poster`,
    kind: 'image',
    durationUs: 0,
  }
  const music: Asset = {
    id: `${YEAR_END_ID}-music`,
    uri: input.musicUri,
    kind: 'audio',
    durationUs: YEAR_END_DURATION_US,
    width: 0,
    height: 0,
  }
  const project: Project = {
    ...createProject({ id: YEAR_END_ID, name: input.name, now: 0 }),
    assets: { [poster.id]: poster, [music.id]: music },
    clips: SHOTS.map((shot, index) => {
      const lengthUs = shot.beats * YEAR_END_BEAT_US
      return {
        id: `shot-${index + 1}`,
        assetId: poster.id,
        inUs: 0,
        outUs: lengthUs,
        volume: 0,
        filter: shot.filter?.kind ?? null,
        filterIntensity: shot.filter?.intensity ?? 1,
        fadeInUs: 0,
        fadeOutUs: 0,
        speed: 1,
        reversed: null,
        effect: shot.effect ?? null,
        ...CLIP_FRAMING,
        keyframes: shot.move(lengthUs),
      }
    }),
    texts: yearEndTexts(
      input.words,
      { from: '2026', to: '2027' },
      YEAR_END_BEAT_US
    ),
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
