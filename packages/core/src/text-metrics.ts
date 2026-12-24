import { decorationAspect, decorationOf } from './decorations.ts'
import type { TextOverlay } from './project.ts'

type FontMetrics = readonly [upper: number, lower: number, line: number]

const SYSTEM_METRICS: FontMetrics = [0.64, 0.54, 1.17]

export const FONT_METRICS: Readonly<Record<string, FontMetrics>> = {
  'Poppins-Bold': [0.67, 0.57, 1.4],
  'Barlow-Bold': [0.6, 0.49, 1.2],
  'Kanit-Bold': [0.62, 0.52, 1.5],
  'TitilliumWeb-Bold': [0.59, 0.47, 1.52],
  'ArchivoBlack-Regular': [0.76, 0.59, 1.09],
  'FjallaOne-Regular': [0.48, 0.42, 1.26],
  'ABeeZee-Regular': [0.62, 0.52, 1.18],
  'PaytoneOne-Regular': [0.66, 0.56, 1.4],
  'AbrilFatface-Regular': [0.67, 0.5, 1.35],
  'DMSerifDisplay-Regular': [0.61, 0.49, 1.37],
  'CrimsonText-Bold': [0.64, 0.47, 1.3],
  'Arvo-Bold': [0.73, 0.58, 1.21],
  'PlayfairDisplaySC-Bold': [0.68, 0.63, 1.33],
  'AlfaSlabOne-Regular': [0.77, 0.58, 1.37],
  'Pacifico-Regular': [0.79, 0.43, 1.76],
  'Lobster-Regular': [0.58, 0.42, 1.25],
  'PermanentMarker-Regular': [0.67, 0.53, 1.43],
  'Sacramento-Regular': [0.95, 0.31, 1.46],
  'Satisfy-Regular': [0.56, 0.39, 1.42],
  'KaushanScript-Regular': [0.66, 0.42, 1.45],
  'IndieFlower-Regular': [0.58, 0.44, 1.46],
  'AmaticSC-Bold': [0.33, 0.31, 1.26],
  'PatrickHand-Regular': [0.48, 0.38, 1.35],
  'Cookie-Regular': [0.51, 0.31, 1.11],
  'Yellowtail-Regular': [0.64, 0.35, 1.27],
  'SpaceMono-Bold': [0.61, 0.61, 1.48],
  'CourierPrime-Bold': [0.6, 0.6, 1.12],
  'IBMPlexMono-Bold': [0.6, 0.6, 1.3],
  'ShareTechMono-Regular': [0.54, 0.54, 1.13],
  'SpecialElite-Regular': [0.61, 0.57, 1.0],
  'VT323-Regular': [0.4, 0.4, 1.0],
  'Anton-Regular': [0.47, 0.44, 1.51],
  'BebasNeue-Regular': [0.39, 0.37, 1.2],
  'Righteous-Regular': [0.63, 0.5, 1.24],
  'Bangers-Regular': [0.42, 0.4, 1.06],
  'LuckiestGuy-Regular': [0.57, 0.56, 1.0],
  TitanOne: [0.68, 0.6, 1.15],
  'RussoOne-Regular': [0.68, 0.56, 1.21],
  'Monoton-Regular': [0.79, 0.71, 1.56],
  'PressStart2P-Regular': [1.0, 1.0, 1.0],
  'Bungee-Regular': [0.71, 0.69, 1.32],
  'Shrikhand-Regular': [0.73, 0.59, 1.46],
  'BlackOpsOne-Regular': [0.7, 0.6, 1.25],
  'Staatliches-Regular': [0.44, 0.42, 1.25],
}

type Look = Pick<TextOverlay, 'font' | 'size' | 'background' | 'text'>

export const estimateTextSize = (look: Look) => {
  const decoration = decorationOf(look)
  if (decoration)
    return {
      width: decorationAspect(decoration) * look.size,
      height: look.size,
    }
  const [upper, lower, line] = FONT_METRICS[look.font] ?? SYSTEM_METRICS
  const lines = look.text.split('\n')
  const widths = lines.map((words) => {
    const capitals = words.match(/\p{Lu}/gu)?.length ?? 0
    return capitals * upper + (words.length - capitals) * lower
  })
  const padding = look.background ? 0.8 : 0
  return {
    width: (Math.max(...widths) + padding) * look.size,
    height: (lines.length * line + padding / 2) * look.size,
  }
}
