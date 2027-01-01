import { audioTrackOf } from './audio.ts'
import type { Project, TextOverlay } from './project.ts'
import { isRevealing } from './text-animation.ts'
import { wordRanges } from './text-spans.ts'
import {
  addText,
  DEFAULT_TEXT_ANIMATION,
  MIN_TEXT_US,
  SYSTEM_FONT,
  withHighlight,
} from './text.ts'
import { layoutClips, projectEndUs } from './timeline.ts'
import { canHighlightWords } from './word-highlight.ts'

export type CaptionWord = {
  text: string
  startUs: number
  endUs: number
  exactEndUs?: number
}

export type CaptionSegment = {
  text: string
  startUs: number
  endUs: number
  words: readonly CaptionWord[]
}

export type CaptionCue = {
  text: string
  startUs: number
  endUs: number
  wordStartsUs?: readonly number[]
}

export type CaptionSource = {
  clipId: string
  uri: string
  inUs: number
  outUs: number
  offsetUs: number
  speed?: number
}

type CaptionOptions = {
  maxCharsPerLine: number
  maxLines: 1 | 2
  maxDurationUs: number
  minDurationUs: number
  minGapUs: number
  maxPauseUs: number
  maxWords: number
}

export const CAPTION_OPTIONS: CaptionOptions = {
  maxCharsPerLine: 32,
  maxLines: 2,
  maxDurationUs: 3_000_000,
  minDurationUs: MIN_TEXT_US,
  minGapUs: 80_000,
  maxPauseUs: 1_000_000,
  maxWords: Number.POSITIVE_INFINITY,
}

export const CAPTION_LAYOUTS = {
  multiLine: CAPTION_OPTIONS,
  singleLine: {
    maxCharsPerLine: 18,
    maxLines: 1,
    maxDurationUs: 1_500_000,
    minDurationUs: MIN_TEXT_US,
    minGapUs: 0,
    maxPauseUs: 600_000,
    maxWords: 3,
  },
} as const satisfies Record<string, CaptionOptions>

export type CaptionLayout = keyof typeof CAPTION_LAYOUTS

export const CAPTION_LAYOUT_IDS: readonly CaptionLayout[] = [
  'singleLine',
  'multiLine',
]

type CaptionLook = Pick<
  TextOverlay,
  | 'color'
  | 'background'
  | 'font'
  | 'stroke'
  | 'shadow'
  | 'size'
  | 'y'
  | 'highlight'
>

const PLAIN = { font: SYSTEM_FONT, stroke: null, shadow: false } as const

const outline = (width: number) => ({ color: '#000000', width })

export const CAPTION_STYLES = {
  classic: {
    ...PLAIN,
    color: '#ffffff',
    background: true,
    size: 0.05,
    y: 0.82,
  },
  karaoke: {
    font: 'Poppins-Bold',
    color: '#ffffff',
    background: false,
    stroke: outline(0.12),
    shadow: false,
    size: 0.06,
    y: 0.78,
    highlight: '#ffd60a',
  },
  impact: {
    font: 'Anton-Regular',
    color: '#ffffff',
    background: false,
    stroke: outline(0.16),
    shadow: true,
    size: 0.075,
    y: 0.76,
    highlight: '#a3ff12',
  },
  punch: {
    font: 'ArchivoBlack-Regular',
    color: '#ffffff',
    background: false,
    stroke: outline(0.12),
    shadow: true,
    size: 0.055,
    y: 0.78,
    highlight: '#ff453a',
  },
  neon: {
    font: 'Kanit-Bold',
    color: '#ffffff',
    background: false,
    stroke: null,
    shadow: true,
    size: 0.06,
    y: 0.78,
    highlight: '#32e6ff',
  },
  boxed: {
    font: 'Poppins-Bold',
    color: '#ffffff',
    background: true,
    stroke: null,
    shadow: false,
    size: 0.05,
    y: 0.8,
    highlight: '#ffd60a',
  },
  bold: { ...PLAIN, color: '#ffd60a', background: false, size: 0.065, y: 0.78 },
  clean: {
    ...PLAIN,
    color: '#ffffff',
    background: false,
    size: 0.045,
    y: 0.86,
  },
} as const satisfies Record<string, CaptionLook>

export type CaptionStyle = keyof typeof CAPTION_STYLES

export const CAPTION_STYLE_IDS = [
  'classic',
  'karaoke',
  'impact',
  'punch',
  'neon',
  'boxed',
  'bold',
  'clean',
] as const satisfies readonly CaptionStyle[]

export const captionLookOf = (style: CaptionStyle): CaptionLook =>
  CAPTION_STYLES[style]

export const isCaption = (text: TextOverlay) => text.group === 'captions'

export const isLinkedCaption = (text: TextOverlay) =>
  isCaption(text) && !text.unlinked && text.keyframes.length === 0

export const captionsInOrder = (project: Project) =>
  project.texts.filter(isCaption).sort((a, b) => a.startUs - b.startUs)

export const captionSources = (project: Project): CaptionSource[] =>
  [
    ...layoutClips(project.clips).filter(
      (clip) =>
        project.assets[clip.assetId]?.kind === 'video' && clip.reversed === null
    ),
    ...project.audioClips.filter(
      (clip) => clip.voice && !audioTrackOf(project, clip.track).muted
    ),
  ]
    .flatMap((clip) => {
      const asset = project.assets[clip.assetId]
      if (!asset || clip.volume === 0) return []
      return [
        {
          clipId: clip.id,
          uri: asset.uri,
          inUs: clip.inUs,
          outUs: clip.outUs,
          offsetUs: clip.startUs,
          speed: clip.speed ?? 1,
        },
      ]
    })
    .sort((a, b) => a.offsetUs - b.offsetUs)

export const splitCaptions = (
  segments: readonly CaptionSegment[],
  options: CaptionOptions = CAPTION_OPTIONS
): CaptionCue[] => {
  const groups = segments
    .flatMap(segmentWords)
    .reduce<CaptionWord[][]>((cues, word) => {
      const current = cues.at(-1)
      if (current && !breaksBefore(current, word, options)) {
        current.push(word)
        return cues
      }
      cues.push([word])
      return cues
    }, [])
  return groups.reduce<CaptionCue[]>((cues, words) => {
    const previous = cues.at(-1)
    const startUs = Math.max(
      words[0]!.startUs,
      previous ? previous.endUs + options.minGapUs : 0
    )
    cues.push({
      text: lines(words, options).join('\n'),
      startUs,
      endUs: Math.max(words.at(-1)!.endUs, startUs + options.minDurationUs),
      wordStartsUs: words.flatMap((word) =>
        wordRanges(word.text).map(() => Math.round(word.startUs) - startUs)
      ),
    })
    return cues
  }, [])
}

export const addCaptions = (
  project: Project,
  segments: readonly CaptionSegment[],
  style: CaptionStyle,
  captionId: (index: number) => string,
  options: CaptionOptions = CAPTION_OPTIONS
): Project =>
  addCaptionCues(project, splitCaptions(segments, options), style, captionId)

export const addCaptionCues = (
  project: Project,
  cues: readonly CaptionCue[],
  style: CaptionStyle,
  captionId: (index: number) => string
): Project => {
  const durationUs = projectEndUs(project)
  const empty = { ...project, texts: [] }
  const worn = captionHighlightOf(project)
  const captions = cues
    .filter(
      (cue) =>
        cue.startUs >= 0 &&
        cue.startUs < durationUs &&
        cue.endUs > cue.startUs &&
        cue.text.trim() !== ''
    )
    .flatMap((cue, index) => {
      const base = addText(empty, captionId(index), cue.startUs, cue.text)
        .texts[0]
      if (!base) return []
      const caption = styled(
        {
          ...base,
          endUs: Math.min(
            Math.max(cue.endUs, base.startUs + MIN_TEXT_US),
            durationUs
          ),
          group: 'captions',
          ...(cue.wordStartsUs && {
            wordStartsUs: cue.wordStartsUs.map(
              (offsetUs) => cue.startUs + offsetUs - base.startUs
            ),
          }),
        },
        style
      )
      return [
        worn && caption.highlight ? withHighlight(caption, worn) : caption,
      ]
    })
  if (captions.length === 0) return project
  const kept = project.texts.filter((text) => !isCaption(text))
  return { ...project, texts: [...kept, ...captions] }
}

export const restyleCaptions = (
  project: Project,
  style: CaptionStyle
): Project => {
  const texts = project.texts.map((text) => {
    if (!isLinkedCaption(text)) return text
    const next = styled(text, style)
    return next.highlight === text.highlight &&
      next.animIn === text.animIn &&
      next.animOut === text.animOut &&
      next.animLoop === text.animLoop &&
      wearsStyle(text, style)
      ? text
      : next
  })
  if (texts.every((text, index) => text === project.texts[index]))
    return project
  return { ...project, texts }
}

export const captionHighlightOf = (project: Project) =>
  project.texts.find(isLinkedCaption)?.highlight ?? null

export const highlightCaptions = (project: Project, color: string): Project => {
  const texts = project.texts.map((text) =>
    isLinkedCaption(text) ? withHighlight(text, color) : text
  )
  return texts.every((text, index) => text === project.texts[index])
    ? project
    : { ...project, texts }
}

export const removeCaptions = (project: Project): Project => {
  const texts = project.texts.filter((text) => !isCaption(text))
  if (texts.length === project.texts.length) return project
  return { ...project, texts }
}

export const captionStyleOf = (project: Project): CaptionStyle | null => {
  const caption = project.texts.find(isLinkedCaption)
  if (!caption) return null
  return CAPTION_STYLE_IDS.find((style) => wearsStyle(caption, style)) ?? null
}

const STYLE_FIELDS = [
  'color',
  'background',
  'font',
  'shadow',
  'size',
  'y',
] as const

const wearsStyle = (text: TextOverlay, style: CaptionStyle) => {
  const look = captionLookOf(style)
  return (
    STYLE_FIELDS.every((field) => look[field] === text[field]) &&
    look.stroke?.color === text.stroke?.color &&
    look.stroke?.width === text.stroke?.width &&
    (look.highlight === undefined) === (text.highlight === undefined)
  )
}

const styled = (text: TextOverlay, style: CaptionStyle): TextOverlay => {
  const { highlight, ...look } = captionLookOf(style)
  const next = withHighlight(
    { ...text, ...look, x: 0.5, keyframes: [] },
    highlight ?? null
  )
  if (!highlight || canHighlightWords(next)) return next
  const { animLoop: _animLoop, ...still } = next
  return {
    ...still,
    animIn: isRevealing(text.animIn.kind)
      ? DEFAULT_TEXT_ANIMATION
      : text.animIn,
    animOut: isRevealing(text.animOut.kind)
      ? DEFAULT_TEXT_ANIMATION
      : text.animOut,
  }
}

const segmentWords = (segment: CaptionSegment): CaptionWord[] => {
  const timed = segment.words.filter((word) => word.text.trim() !== '')
  if (timed.length > 0)
    return timed.map((word) => ({
      text: word.text.trim(),
      startUs: word.startUs,
      endUs: Math.max(word.endUs, word.startUs),
    }))
  return interpolatedWords(segment)
}

const interpolatedWords = (segment: CaptionSegment): CaptionWord[] => {
  const tokens = segment.text.split(/\s+/).filter((token) => token !== '')
  const weights = tokens.map((token) => token.length + 1)
  const total = weights.reduce((sum, weight) => sum + weight, 0)
  const spanUs = Math.max(0, segment.endUs - segment.startUs)
  return tokens.map((token, index) => {
    const before = weights
      .slice(0, index)
      .reduce((sum, weight) => sum + weight, 0)
    return {
      text: token,
      startUs: segment.startUs + Math.round((spanUs * before) / total),
      endUs:
        segment.startUs +
        Math.round((spanUs * (before + weights[index]!)) / total),
    }
  })
}

const breaksBefore = (
  cue: readonly CaptionWord[],
  word: CaptionWord,
  options: CaptionOptions
) => {
  const previous = cue.at(-1)!
  if (cue.length >= options.maxWords) return true
  if (word.startUs - previous.endUs > options.maxPauseUs) return true
  if (word.endUs - cue[0]!.startUs > options.maxDurationUs) return true
  if (endsSentence(previous.text) || startsSentence(word.text))
    if (textLength(cue) >= options.maxCharsPerLine / 2) return true
  return (
    greedyLineCount([...cue, word], options.maxCharsPerLine) > options.maxLines
  )
}

const lines = (words: readonly CaptionWord[], options: CaptionOptions) => {
  const texts = words.map((word) => word.text)
  if (options.maxLines === 1 || textLength(words) <= options.maxCharsPerLine)
    return [texts.join(' ')]
  const splits = texts.slice(1).map((_, offset) => {
    const first = texts.slice(0, offset + 1).join(' ')
    const second = texts.slice(offset + 1).join(' ')
    const clause = /[,;:]$/.test(texts[offset]!) ? 4 : 0
    return {
      lines: [first, second],
      fits: Math.max(first.length, second.length) <= options.maxCharsPerLine,
      score: Math.max(first.length, second.length) - clause,
    }
  })
  const candidates = splits.some((split) => split.fits)
    ? splits.filter((split) => split.fits)
    : splits
  const best = candidates.reduce<(typeof splits)[number] | undefined>(
    (winner, split) => (!winner || split.score < winner.score ? split : winner),
    undefined
  )
  return best ? best.lines : [texts.join(' ')]
}

const greedyLineCount = (words: readonly CaptionWord[], maxChars: number) =>
  words.reduce(
    (state, word) => {
      if (state.length === 0) return { count: 1, length: word.text.length }
      if (state.length + 1 + word.text.length <= maxChars)
        return {
          count: state.count,
          length: state.length + 1 + word.text.length,
        }
      return { count: state.count + 1, length: word.text.length }
    },
    { count: 0, length: 0 }
  ).count

const textLength = (words: readonly CaptionWord[]) =>
  words.reduce((sum, word) => sum + word.text.length, 0) + words.length - 1

const endsSentence = (text: string) => /[.!?…]["»”’')\]]*$/.test(text)

const startsSentence = (text: string) => /^[¿¡]/.test(text)
