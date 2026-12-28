import type { TextOverlay } from './project.ts'
import { isRevealing } from './text-animation.ts'
import { styleSpans, type WordRange, wordRanges } from './text-spans.ts'
import { clamp } from './timeline.ts'

type HighlightableText = Pick<
  TextOverlay,
  | 'text'
  | 'startUs'
  | 'endUs'
  | 'spans'
  | 'keyframes'
  | 'animIn'
  | 'animOut'
  | 'animLoop'
  | 'highlight'
  | 'wordStartsUs'
>

type Piece = { startUs: number; word: WordRange }

export const canHighlightWords = (
  text: Pick<TextOverlay, 'animIn' | 'animOut' | 'animLoop'>
) =>
  !isRevealing(text.animIn.kind) &&
  !isRevealing(text.animOut.kind) &&
  (text.animLoop?.kind ?? 'none') === 'none'

export const spokenWordPieces = <T extends HighlightableText>(
  text: T
): Omit<T, 'highlight' | 'wordStartsUs'>[] => {
  const { highlight, wordStartsUs: _wordStartsUs, ...plain } = text
  if (!highlight || !canHighlightWords(text)) return [plain]
  const pieces = highlightPieces(text)
  return pieces.map((piece, index) => ({
    ...plain,
    startUs: piece.startUs,
    endUs: pieces[index + 1]?.startUs ?? text.endUs,
    spans: highlightedSpans(text, piece.word, highlight),
    keyframes: text.keyframes.map((keyframe) => ({
      ...keyframe,
      offsetUs: keyframe.offsetUs - (piece.startUs - text.startUs),
    })),
    animIn: index === 0 ? text.animIn : { ...text.animIn, kind: 'none' },
    animOut:
      index === pieces.length - 1
        ? text.animOut
        : { ...text.animOut, kind: 'none' },
  }))
}

const highlightedSpans = (
  text: HighlightableText,
  { start, end }: WordRange,
  color: string
) =>
  text.spans?.length
    ? styleSpans(text.text, text.spans, start, end, { color })
    : [{ start, end, color }]

const highlightPieces = (text: HighlightableText) => {
  const words = wordRanges(text.text)
  const startsUs = wordStarts(text, words)
  const steady = steadyWindow(text)
  return words.reduce<Piece[]>((pieces, word, index) => {
    const startUs =
      index === 0
        ? text.startUs
        : clamp(
            Math.round(text.startUs + startsUs[index]!),
            steady.startUs,
            steady.endUs
          )
    if (startUs >= text.endUs) return pieces
    if (pieces.at(-1)?.startUs === startUs) pieces.pop()
    pieces.push({ startUs, word })
    return pieces
  }, [])
}

const wordStarts = (text: HighlightableText, words: readonly WordRange[]) => {
  if (text.wordStartsUs?.length === words.length) return text.wordStartsUs
  const total = words.reduce((sum, word) => sum + word.word.length + 1, 0)
  const lengthUs = text.endUs - text.startUs
  return words.reduce<{ startsUs: number[]; before: number }>(
    (state, word) => {
      state.startsUs.push((lengthUs * state.before) / total)
      state.before += word.word.length + 1
      return state
    },
    { startsUs: [], before: 0 }
  ).startsUs
}

const steadyWindow = (text: HighlightableText) => {
  const inUs = text.animIn.kind === 'none' ? 0 : text.animIn.durationUs
  const outUs = text.animOut.kind === 'none' ? 0 : text.animOut.durationUs
  const lengthUs = text.endUs - text.startUs
  const fit = inUs + outUs > lengthUs ? lengthUs / (inUs + outUs) : 1
  const startUs = text.startUs + Math.round(inUs * fit)
  return {
    startUs,
    endUs: Math.max(startUs, text.endUs - Math.round(outUs * fit)),
  }
}
