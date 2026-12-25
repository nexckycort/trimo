import {
  type Decoration,
  DECORATION_FONT,
  decorationGlyph,
} from '../decorations.ts'
import type { TextOverlay } from '../project.ts'

export type YearEndWords = {
  rewind: string
  remember: string
  verbs: readonly [string, string, string, string]
  thanks: string
  hopes: readonly [string, string, string]
  happy: string
  wish: string
}

const GOLD = '#ffd166'
const CORAL = '#ff4d6d'
const SKY = '#5cd6ff'
const WHITE = '#ffffff'

const none = { kind: 'none', durationUs: 400_000 } as const
const soft = { kind: 'fade', durationUs: 400_000 } as const
const slam = { kind: 'zoom', durationUs: 180_000 } as const
const rise = { kind: 'slideUp', durationUs: 500_000 } as const

type Look = Pick<TextOverlay, 'x' | 'y' | 'size' | 'color'> &
  Partial<TextOverlay>

type Span = { from: number; beats: number }

export const yearEndTexts = (
  words: YearEndWords,
  oldYear: string,
  beatUs: number
): TextOverlay[] => {
  const text = (
    id: string,
    span: Span,
    content: string,
    look: Look & Pick<TextOverlay, 'font'>
  ): TextOverlay => ({
    id,
    text: content,
    startUs: Math.round(span.from * beatUs),
    endUs: Math.round((span.from + span.beats) * beatUs),
    background: false,
    keyframes: [],
    align: 'center',
    stroke: null,
    shadow: false,
    animIn: none,
    animOut: none,
    ...look,
  })
  const drawn = (id: string, span: Span, name: Decoration, look: Look) =>
    text(id, span, decorationGlyph(name), { font: DECORATION_FONT, ...look })
  const verb = (
    index: 0 | 1 | 2 | 3,
    span: Span,
    look: Pick<Look, 'y' | 'color'>
  ) =>
    text(`verb-${index + 1}`, span, words.verbs[index], {
      font: 'Anton-Regular',
      x: 0.5,
      size: 0.17,
      shadow: true,
      animIn: slam,
      ...look,
    })
  const hope = (
    index: 0 | 1 | 2,
    from: number,
    look: Pick<Look, 'y' | 'color'>
  ) =>
    text(`hope-${index + 1}`, { from, beats: 2 }, words.hopes[index], {
      font: 'Anton-Regular',
      x: 0.5,
      size: 0.1,
      shadow: true,
      animIn: slam,
      ...look,
    })

  return [
    text('rewind', { from: 0, beats: 4 }, words.rewind, {
      font: 'VT323-Regular',
      x: 0.5,
      y: 0.5,
      size: 0.068,
      color: WHITE,
      shadow: true,
      animIn: { kind: 'typewriter', durationUs: 1_100_000, cursor: true },
    }),
    text('remember', { from: 4, beats: 4 }, words.remember, {
      font: 'VT323-Regular',
      x: 0.5,
      y: 0.5,
      size: 0.084,
      color: WHITE,
      shadow: true,
      animIn: { kind: 'typewriter', durationUs: 600_000, cursor: true },
      animLoop: { kind: 'shake', speed: 1 },
    }),
    text('old-year', { from: 8, beats: 2 }, oldYear, {
      font: 'Anton-Regular',
      x: 0.5,
      y: 0.5,
      size: 0.27,
      color: WHITE,
      shadow: true,
      animIn: slam,
    }),
    verb(0, { from: 10, beats: 2 }, { y: 0.7, color: GOLD }),
    verb(1, { from: 12, beats: 4 }, { y: 0.3, color: SKY }),
    verb(2, { from: 16, beats: 4 }, { y: 0.7, color: CORAL }),
    verb(3, { from: 20, beats: 4 }, { y: 0.66, color: WHITE }),
    drawn('love', { from: 20, beats: 4 }, 'heart', {
      x: 0.5,
      y: 0.815,
      size: 0.1,
      color: CORAL,
      animIn: { kind: 'bounce', durationUs: 500_000 },
      animLoop: { kind: 'pulse', speed: 2.4 },
    }),
    text('thanks', { from: 24, beats: 6 }, words.thanks, {
      font: 'Pacifico-Regular',
      x: 0.5,
      y: 0.68,
      size: 0.058,
      color: WHITE,
      shadow: true,
      animIn: rise,
      animOut: soft,
    }),
    hope(0, 42, { y: 0.7, color: GOLD }),
    hope(1, 44, { y: 0.32, color: SKY }),
    hope(2, 46, { y: 0.7, color: CORAL }),
    text('happy', { from: 48, beats: 8 }, words.happy, {
      font: 'PlayfairDisplaySC-Bold',
      x: 0.5,
      y: 0.68,
      size: 0.07,
      color: WHITE,
      shadow: true,
      animIn: { kind: 'blur', durationUs: 900_000 },
    }),
    drawn('happy-line', { from: 49, beats: 7 }, 'line', {
      x: 0.5,
      y: 0.785,
      size: 0.012,
      color: GOLD,
      animIn: soft,
    }),
    text('wish', { from: 50, beats: 6 }, words.wish, {
      font: 'Poppins-Bold',
      x: 0.5,
      y: 0.825,
      size: 0.026,
      color: GOLD,
      shadow: true,
      animIn: rise,
    }),
  ]
}
