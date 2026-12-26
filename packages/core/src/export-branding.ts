import { fillScale } from './framing.ts'
import {
  type Asset,
  type Clip,
  CLIP_FRAMING,
  CLIP_TRANSFORM,
  type Project,
  type TextOverlay,
} from './project.ts'
import { projectEndUs } from './timeline.ts'

export const OUTRO_US = 2_000_000
const OUTRO_ID = 'trimo-outro'
const SETTLE_US = 600_000

export type ExportBranding = {
  watermark: boolean
  outro: Pick<Asset, 'uri' | 'width' | 'height'> | null
}

export const withBranding = (
  project: Project,
  branding: ExportBranding
): Project => {
  const endUs = projectEndUs(project)
  if (endUs === 0) return project
  const marked = branding.watermark
    ? { ...project, texts: [...project.texts, watermark(endUs)] }
    : project
  if (!branding.outro) return marked
  const card: Asset = {
    ...branding.outro,
    id: OUTRO_ID,
    kind: 'image',
    durationUs: 0,
  }
  return {
    ...marked,
    assets: { ...marked.assets, [card.id]: card },
    clips: [...marked.clips, outroClip(card, project)],
  }
}

const none = { kind: 'none', durationUs: 400_000 } as const

const watermark = (endUs: number): TextOverlay => ({
  id: 'trimo-watermark',
  text: 'TRIMO',
  startUs: 0,
  endUs,
  x: 0.89,
  y: 0.95,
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
