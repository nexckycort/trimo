import { addProjectFont } from './font-library.ts'
import { fillScale } from './framing.ts'
import {
  type Asset,
  type Canvas,
  type Clip,
  CLIP_FRAMING,
  CLIP_TRANSFORM,
  type ImportedFont,
  type Project,
  type TextOverlay,
} from './project.ts'
import { projectDurationUs, projectEndUs } from './timeline.ts'

export const OUTRO_US = 2_000_000
const OUTRO_ID = 'trimo-outro'
const SETTLE_US = 600_000
const MARK_FONT = { id: 'trimo-mark', name: 'Trimo Mark' }
const MARK_ASPECT = 1.229
const MARK_SIZE = 0.04
const MARK_MARGIN = 0.05

export const WATERMARK_SIDES = ['left', 'right'] as const
export const WATERMARK_EDGES = ['top', 'bottom'] as const

export type WatermarkPlace = {
  side: (typeof WATERMARK_SIDES)[number]
  edge: (typeof WATERMARK_EDGES)[number]
}

type ExportBranding = {
  watermark: { place: WatermarkPlace; fontUri: string } | null
  outro: Pick<Asset, 'uri' | 'width' | 'height'> | null
}

export const withBranding = (
  project: Project,
  branding: ExportBranding
): Project => {
  const endUs = projectEndUs(project)
  if (endUs === 0) return project
  const marked = branding.watermark
    ? signed(project, branding.watermark.place, {
        ...MARK_FONT,
        uri: branding.watermark.fontUri,
      })
    : project
  if (!branding.outro) return marked
  const card: Asset = {
    ...branding.outro,
    id: OUTRO_ID,
    kind: 'image',
    durationUs: 0,
  }
  const outro = outroClip(card, project)
  const assets = { ...marked.assets, [card.id]: card }
  if (endUs > projectDurationUs(project)) {
    const overlay = {
      id: outro.id,
      assetId: outro.assetId,
      startUs: endUs,
      inUs: 0,
      outUs: OUTRO_US,
      volume: 0,
      transform: outro.transform,
      keyframes: outro.keyframes,
    }
    return { ...marked, assets, overlays: [...marked.overlays, overlay] }
  }
  return { ...marked, assets, clips: [...marked.clips, outro] }
}

const none = { kind: 'none', durationUs: 400_000 } as const

const signed = (
  project: Project,
  place: WatermarkPlace,
  font: ImportedFont
): Project => ({
  ...addProjectFont(project, font),
  texts: [...project.texts, watermark(project, place)],
})

export const watermarkBox = (
  canvas: Pick<Canvas, 'width' | 'height'>,
  place: WatermarkPlace
) => {
  const height = MARK_SIZE * Math.max(canvas.width, canvas.height)
  const width = height * MARK_ASPECT
  const margin = MARK_MARGIN * Math.min(canvas.width, canvas.height)
  return {
    x: place.side === 'left' ? margin : canvas.width - margin - width,
    y: place.edge === 'top' ? margin : canvas.height - margin - height,
    width,
    height,
  }
}

const watermark = (project: Project, place: WatermarkPlace): TextOverlay => {
  const box = watermarkBox(project.canvas, place)
  return {
    id: 'trimo-watermark',
    text: 'T',
    startUs: 0,
    endUs: projectEndUs(project),
    x: (box.x + box.width / 2) / project.canvas.width,
    y: (box.y + box.height / 2) / project.canvas.height,
    size: box.height / project.canvas.height,
    color: '#ffffff',
    background: false,
    keyframes: [],
    font: MARK_FONT.id,
    align: 'center',
    stroke: null,
    shadow: true,
    animIn: none,
    animOut: none,
  }
}

const outroClip = (card: Asset, project: Project): Clip => {
  const scale = fillScale(card, CLIP_FRAMING.crop, project.canvas, 0)
  return {
    ...CLIP_FRAMING,
    id: OUTRO_ID,
    assetId: card.id,
    inUs: 0,
    outUs: OUTRO_US,
    volume: 0,
    filter: null,
    filterIntensity: 1,
    fadeInUs: 0,
    fadeOutUs: 0,
    speed: 1,
    reversed: null,
    effect: null,
    transform: { ...CLIP_TRANSFORM, scale },
    keyframes: [
      {
        offsetUs: 0,
        easing: 'easeOut',
        transform: { ...CLIP_TRANSFORM, scale: scale * 1.25 },
      },
      {
        offsetUs: SETTLE_US,
        easing: 'linear',
        transform: { ...CLIP_TRANSFORM, scale },
      },
    ],
  }
}
