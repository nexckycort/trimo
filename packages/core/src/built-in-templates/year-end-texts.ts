import {
  type Decoration,
  DECORATION_FONT,
  decorationGlyph,
} from '../decorations.ts'
import type { TextAnimation, TextOverlay } from '../project.ts'

export type YearEndWords = {
  rewind: string
  remember: string
  verbs: readonly [string, string, string, string]
  thanks: string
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

const FIREWORKS = [
  [36, 0.27, 0.2, 0.32, GOLD],
  [36.5, 0.76, 0.3, 0.26, CORAL],
  [37, 0.56, 0.12, 0.24, WHITE],
  [38, 0.62, 0.16, 0.3, SKY],
  [38.5, 0.2, 0.34, 0.24, GOLD],
  [39.5, 0.82, 0.3, 0.22, WHITE],
  [40, 0.72, 0.2, 0.32, GOLD],
  [41, 0.28, 0.17, 0.28, CORAL],
  [42, 0.8, 0.14, 0.22, WHITE],
  [42.5, 0.5, 0.3, 0.26, SKY],
  [44, 0.24, 0.22, 0.34, GOLD],
  [44.5, 0.78, 0.17, 0.28, WHITE],
  [45.5, 0.54, 0.32, 0.22, CORAL],
  [46, 0.52, 0.16, 0.3, SKY],
  [47, 0.18, 0.32, 0.24, WHITE],
  [48, 0.26, 0.2, 0.3, CORAL],
  [48.5, 0.74, 0.24, 0.34, GOLD],
  [49.5, 0.48, 0.13, 0.26, SKY],
  [50, 0.2, 0.3, 0.26, GOLD],
] as const

type Look = Pick<TextOverlay, 'x' | 'y' | 'size' | 'color'> &
  Partial<TextOverlay>

type Span = { from: number; beats: number }

export const yearEndTexts = (
  words: YearEndWords,
  years: { from: string; to: string },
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
  const count = (digit: string, from: number, color: string) => [
    drawn(`ring-${digit}`, { from, beats: 2 }, 'ring', {
      x: 0.5,
      y: 0.5,
      size: 0.3,
      color,
      animIn: slam,
      animOut: { kind: 'zoom', durationUs: 200_000 },
    }),
    text(`count-${digit}`, { from, beats: 2 }, digit, {
      font: 'Anton-Regular',
      x: 0.5,
      y: 0.5,
      size: 0.24,
      color: WHITE,
      shadow: true,
      keyframes: [
        { offsetUs: 0, x: 0.5, y: 0.5, size: 0.4, easing: 'easeOut' },
        { offsetUs: 260_000, x: 0.5, y: 0.5, size: 0.24, easing: 'linear' },
        { offsetUs: 2 * beatUs, x: 0.5, y: 0.5, size: 0.2, easing: 'linear' },
      ],
    }),
  ]
  const firework = (
    index: number,
    from: number,
    x: number,
    y: number,
    size: number,
    color: string
  ) =>
    drawn(`firework-${index}`, { from, beats: 2 }, 'firework', {
      x,
      y,
      size,
      color,
      rotation: (index * 37) % 90,
      animOut: { kind: 'fade', durationUs: 550_000 } satisfies TextAnimation,
      keyframes: [
        { offsetUs: 0, x, y, size: size * 0.08, easing: 'easeOut' },
        { offsetUs: 420_000, x, y, size, easing: 'linear' },
        {
          offsetUs: 2 * beatUs,
          x,
          y: y + 0.015,
          size: size * 1.08,
          easing: 'linear',
        },
      ],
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
    text('old-year', { from: 8, beats: 2 }, years.from, {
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
    ...count('3', 30, GOLD),
    ...count('2', 32, CORAL),
    ...count('1', 34, SKY),
    ...FIREWORKS.map(([from, x, y, size, color], index) =>
      firework(index + 1, from, x, y, size, color)
    ),
    text('new-year', { from: 36, beats: 16 }, years.to, {
      font: 'Anton-Regular',
      x: 0.5,
      y: 0.69,
      size: 0.24,
      color: WHITE,
      shadow: true,
      animIn: { kind: 'pop', durationUs: 420_000 },
      animLoop: { kind: 'pulse', speed: 0.6 },
    }),
    text('happy', { from: 36, beats: 16 }, words.happy, {
      font: 'Pacifico-Regular',
      x: 0.5,
      y: 0.545,
      size: 0.112,
      color: GOLD,
      shadow: true,
      rotation: -6,
      animIn: { kind: 'bounce', durationUs: 700_000 },
    }),
    text('wish', { from: 44, beats: 8 }, words.wish, {
      font: 'Poppins-Bold',
      x: 0.5,
      y: 0.83,
      size: 0.034,
      color: WHITE,
      shadow: true,
      animIn: rise,
    }),
  ]
}
