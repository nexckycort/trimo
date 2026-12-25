import type { TextOverlay } from './project.ts'

export const DECORATION_FONT = 'TrimoDecorations-Regular'

// Glyphs are assigned in this order: append new ones, never reorder or remove.
const ASPECTS = {
  sparkle: 1,
  star: 1,
  heart: 1,
  burst: 1,
  dot: 1,
  ring: 1,
  underline: 6,
  wave: 6,
  line: 12,
  bracketLeft: 0.32,
  bracketRight: 0.32,
  viewfinder: 1.7,
  tape: 3.2,
  note: 1.3,
  clip: 0.42,
  arrow: 1.3,
  snowflake: 1,
  tree: 0.8,
  holly: 1.5,
  bell: 0.92,
  gift: 1,
  bauble: 0.78,
  bubble: 1.5,
  ribbon: 4.4,
  quote: 1.2,
  rays: 1.4,
  loop: 2.6,
  brush: 4.2,
  flower: 1,
  sun: 1,
  moon: 0.8,
  bolt: 0.62,
  ticket: 2.4,
  plus: 1,
  card: 1.6,
  scallop: 1,
  firework: 1,
} satisfies Record<string, number>

export type Decoration = keyof typeof ASPECTS

const isDecorationName = (name: string): name is Decoration => name in ASPECTS

export const DECORATIONS: readonly Decoration[] =
  Object.keys(ASPECTS).filter(isDecorationName)

const FIRST_CODE = 0xe000

export const decorationAspect = (decoration: Decoration) => ASPECTS[decoration]

export const decorationGlyph = (decoration: Decoration) =>
  String.fromCharCode(FIRST_CODE + DECORATIONS.indexOf(decoration))

export const decorationOf = (
  text: Pick<TextOverlay, 'font' | 'text'>
): Decoration | undefined =>
  text.font === DECORATION_FONT
    ? DECORATIONS[text.text.charCodeAt(0) - FIRST_CODE]
    : undefined

export const isDecoration = (text: Pick<TextOverlay, 'font'>) =>
  text.font === DECORATION_FONT
