import { fillScale } from './framing.ts'
import {
  type Asset,
  type Clip,
  CLIP_FRAMING,
  CLIP_TRANSFORM,
  type Project,
  type TextOverlay,
} from './project.ts'
import { projectDurationUs, projectEndUs } from './timeline.ts'

export const OUTRO_US = 2_000_000
const OUTRO_ID = 'trimo-outro'
const SETTLE_US = 600_000

export const WATERMARK_SIDES = ['left', 'right'] as const
export const WATERMARK_EDGES = ['top', 'bottom'] as const

export type WatermarkPlace = {
  side: (typeof WATERMARK_SIDES)[number]
  edge: (typeof WATERMARK_EDGES)[number]
}

type ExportBranding = {
  watermark: WatermarkPlace | null
  outro: Pick<Asset, 'uri' | 'width' | 'height'> | null
}

export const withBranding = (
  project: Project,
  branding: ExportBranding
): Project => {
  const endUs = projectEndUs(project)
  if (endUs === 0) return project
  const marked = branding.watermark
    ? {
        ...project,
        texts: [...project.texts, watermark(branding.watermark, endUs)],
      }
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

const watermark = (place: WatermarkPlace, endUs: number): TextOverlay => ({
  id: 'trimo-watermark',
  text: 'TRIMO',
  startUs: 0,
  endUs,
  x: place.side === 'left' ? 0.11 : 0.89,
  y: place.edge === 'top' ? 0.05 : 0.95,
  size: 0.045,
  color: '#ffffff',
  background: false,
  keyframes: [],
  font: 'Anton-Regular',
  align: 'center',
  stroke: null,
  shadow: true,
  animIn: none,
  animOut: none,
})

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
