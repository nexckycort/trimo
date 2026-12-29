import { createProject, type Project, type TextOverlay } from '../project.ts'
import { type Template, TEMPLATE_VERSION } from '../template.ts'
import { clamp } from '../timeline.ts'
import { backdropMark, evenSlots, type Picture, picture } from './backdrop.ts'
import {
  BURST_BACKDROP,
  BURST_SHADE,
  BURST_SHADOW,
  BURST_US,
  BURST_VIGNETTE,
  burstLayers,
  FIRST_CUT,
  frameUs,
  isBurst,
} from './burst-layers.ts'
import { setTemplateMusic, type Song, songAsset } from './template-music.ts'

export const YEAR_BURST_ID = 'built-in-year-burst-2026'
export const MIN_BURST_PICKS = 7
export const MAX_BURST_PICKS = 20
const SAMPLE_PICKS = 12
const SAMPLE_ID = `${YEAR_BURST_ID}-sample`

export type YearBurstWords = {
  season: string
  hours: string
  home: readonly [string, string, string]
  document: string
  night: readonly [string, string, string]
  summit: string
  beauty: readonly [string, string]
  family: readonly [string, string]
}

export const yearBurstTemplate = (input: {
  name: string
  words: YearBurstWords
  sample: Picture
  shade: Picture
  vignette: Picture
  shadow: Picture
  song: Song
}): Template => {
  const sample = picture(SAMPLE_ID, input.sample)
  const assets = [
    sample,
    picture(BURST_SHADE, input.shade),
    picture(BURST_VIGNETTE, input.vignette),
    picture(BURST_SHADOW, input.shadow),
  ]
  const project: Project = {
    ...createProject({ id: YEAR_BURST_ID, name: input.name, now: 0 }),
    canvas: { width: 1920, height: 1080, fps: 30 },
    assets: Object.fromEntries(assets.map((asset) => [asset.id, asset])),
    texts: burstTexts(input.words),
    overlays: [backdropMark(BURST_BACKDROP, sample.id)],
  }
  return {
    version: TEMPLATE_VERSION,
    id: YEAR_BURST_ID,
    name: input.name,
    createdAt: 0,
    project: setTemplateMusic(
      withSlots(project, sample.id, SAMPLE_PICKS),
      songAsset(`${YEAR_BURST_ID}-music-1`, input.song)
    ),
  }
}

export const yearBurstFor = (template: Template, count: number): Template => {
  const sample = template.project.clips[0]
  if (!sample || count === 0 || !isBurst(template.project)) return template
  return {
    ...template,
    project: withSlots(
      template.project,
      sample.assetId,
      clamp(count, MIN_BURST_PICKS, MAX_BURST_PICKS)
    ),
  }
}

const withSlots = (project: Project, assetId: string, count: number) =>
  burstLayers({ ...project, clips: evenSlots(assetId, count, BURST_US) })

const YEAR_ENDS = 110
const LAST_FRAME = 420
const none = { kind: 'none', durationUs: 400_000 } as const

const burstTexts = (words: YearBurstWords): TextOverlay[] => [
  title('year', '2026', [0, YEAR_ENDS], { size: 0.052 }),
  title('season', words.season, [YEAR_ENDS, 155], {
    x: 0.25,
    y: 0.48,
    size: 0.1,
  }),
  title('hours', words.hours, [155, FIRST_CUT], { size: 0.032, y: 0.56 }),
  title('home-1', words.home[0], [FIRST_CUT, 247], {
    x: 0.2,
    y: 0.55,
    size: 0.13,
  }),
  title('home-2', words.home[1], [FIRST_CUT, 247], {
    x: 0.78,
    y: 0.55,
    size: 0.13,
  }),
  title('home-3', words.home[2], [FIRST_CUT, 247], { y: 0.86, size: 0.026 }),
  title('document', words.document, [247, 274], { y: 0.4, size: 0.062 }),
  title('night-1', words.night[0], [274, 311], { x: 0.26, size: 0.13 }),
  title('night-2', words.night[1], [274, 311], { x: 0.74, size: 0.13 }),
  title('night-3', words.night[2], [274, 311], { y: 0.86, size: 0.026 }),
  title('summit', words.summit, [311, 339], {
    y: 0.27,
    size: 0.19,
    font: 'BebasNeue-Regular',
  }),
  title('beauty-1', words.beauty[0], [339, 375], {
    x: 0.19,
    y: 0.28,
    size: 0.05,
  }),
  title('beauty-2', words.beauty[1], [339, 375], {
    x: 0.19,
    y: 0.35,
    size: 0.085,
  }),
  title('family-1', words.family[0], [375, LAST_FRAME], {
    x: 0.2,
    y: 0.55,
    size: 0.13,
  }),
  title('family-2', words.family[1], [375, LAST_FRAME], {
    x: 0.77,
    y: 0.55,
    size: 0.13,
  }),
  title('small-year', '2026', [YEAR_ENDS, LAST_FRAME], { size: 0.026 }),
]

const title = (
  id: string,
  text: string,
  [from, to]: readonly [number, number],
  look: Partial<TextOverlay> & Pick<TextOverlay, 'size'>
): TextOverlay => ({
  id,
  text,
  startUs: from === 0 ? 0 : frameUs(from),
  endUs: frameUs(to),
  x: 0.5,
  y: 0.5,
  color: '#ffffff',
  background: false,
  font: 'Poppins-Bold',
  align: 'center',
  stroke: null,
  shadow: true,
  animIn: none,
  animOut: none,
  keyframes: [],
  ...look,
})
