import type { CaptionSegment, CaptionWord } from './captions.ts'
import type { Project } from './project.ts'
import { removeRanges, type TimeRange } from './remove-ranges.ts'
import { layoutClips, MIN_CLIP_US, type PlacedClip } from './timeline.ts'

export type TranscriptWord = CaptionWord & { timed: boolean }

export const MAX_TRANSCRIPT_MINUTES = 10

type TranscriptSource = {
  projectId: string
  clipId: string
  uri: string
  inUs: number
  outUs: number
  offsetUs: number
}

export const transcriptSource = (project: Project, clipId: string) => {
  const clips = layoutClips(project.clips)
  const index = clips.findIndex((clip) => clip.id === clipId)
  const clip = clips[index]
  const asset = clip && project.assets[clip.assetId]
  if (
    !clip ||
    asset?.kind !== 'video' ||
    clip.volume === 0 ||
    clip.speed !== 1 ||
    clip.reversed !== null ||
    !plainTiming(clip) ||
    (clips[index - 1]?.transitionUs ?? 0) > 0
  )
    return { status: 'unsupported' } as const
  if (clip.endUs - clip.startUs > MAX_TRANSCRIPT_MINUTES * 60_000_000)
    return { status: 'tooLong' } as const
  return {
    status: 'ready',
    source: {
      projectId: project.id,
      clipId,
      uri: asset.uri,
      inUs: clip.inUs,
      outUs: clip.outUs,
      offsetUs: clip.startUs,
    },
  } as const
}

const plainTiming = (clip: PlacedClip) =>
  !clip.transition &&
  !clip.animIn &&
  !clip.animOut &&
  clip.fadeInUs === 0 &&
  clip.fadeOutUs === 0 &&
  clip.keyframes.length === 0

export const sameTranscriptSource = (
  a: TranscriptSource,
  b: TranscriptSource
) =>
  a.projectId === b.projectId &&
  a.clipId === b.clipId &&
  a.uri === b.uri &&
  a.inUs === b.inUs &&
  a.outUs === b.outUs &&
  a.offsetUs === b.offsetUs

export const timedTranscript = (
  segments: readonly CaptionSegment[],
  source: TranscriptSource
): TranscriptWord[] => {
  const endUs = source.offsetUs + source.outUs - source.inUs
  return segments
    .flatMap((segment) => segment.words)
    .map(({ exactEndUs, ...word }) => ({
      ...word,
      endUs: exactEndUs ?? word.endUs,
    }))
    .filter(
      (word) =>
        word.text.trim() !== '' &&
        Number.isSafeInteger(word.startUs) &&
        Number.isSafeInteger(word.endUs) &&
        word.startUs >= source.offsetUs &&
        word.startUs < endUs &&
        word.endUs <= endUs
    )
    .map((word) => ({ ...word, timed: word.endUs > word.startUs }))
    .sort((a, b) => a.startUs - b.startUs || a.endUs - b.endUs)
}

const fillers: Record<string, RegExp> = {
  en: /^(u+m+|u+h+|e+rm+|h+m{2,})$/,
  es: /^(e+h+|e+m{2,}|m{2,})$/,
}

export const fillerWord = (text: string, language: string) => {
  const word = text.toLowerCase().replace(/[^\p{L}]/gu, '')
  if (language === 'auto')
    return Object.values(fillers).some((pattern) => pattern.test(word))
  return Object.hasOwn(fillers, language) && fillers[language]!.test(word)
}

export const toggleTranscriptSelection = (
  words: readonly TranscriptWord[],
  picked: ReadonlySet<number>,
  anchor: number | null,
  index: number,
  extend: boolean
) => {
  const next = new Set(picked)
  if (!words[index]?.timed) return next
  if (extend && anchor !== null) {
    const low = Math.min(anchor, index)
    const high = Math.max(anchor, index)
    for (let at = low; at <= high; at++) {
      if (words[at]?.timed) next.add(at)
    }
    return next
  }
  if (next.has(index)) next.delete(index)
  else next.add(index)
  return next
}

const selectedRanges = (
  words: readonly TranscriptWord[],
  picked: ReadonlySet<number>
): TimeRange[] =>
  words.reduce<TimeRange[]>((ranges, word, index) => {
    if (!word.timed || !picked.has(index)) return ranges
    const last = ranges.at(-1)
    if (
      last &&
      picked.has(index - 1) &&
      words[index - 1]?.timed &&
      word.startUs - last.endUs < MIN_CLIP_US
    ) {
      last.endUs = Math.max(last.endUs, word.endUs)
    } else ranges.push({ startUs: word.startUs, endUs: word.endUs })
    return ranges
  }, [])

type CutReason = 'empty' | 'stale' | 'speech' | 'tiny' | 'whole' | 'layers'
type CutPlan =
  | { status: 'ready'; ranges: TimeRange[]; removedUs: number }
  | { status: CutReason }

export const planTranscriptCut = (
  project: Project,
  source: TranscriptSource,
  words: readonly TranscriptWord[],
  picked: ReadonlySet<number>
): CutPlan => {
  if (picked.size === 0) return { status: 'empty' }
  const current = transcriptSource(project, source.clipId)
  if (
    current.status !== 'ready' ||
    !sameTranscriptSource(current.source, source)
  )
    return { status: 'stale' }
  const ranges = selectedRanges(words, picked)
  if (ranges.length === 0) return { status: 'empty' }
  if (cutsKeptSpeech(words, picked, ranges)) return { status: 'speech' }
  const clipEnd = source.offsetUs + source.outUs - source.inUs
  const remainder = ranges
    .map(
      (range, at) => range.startUs - (ranges[at - 1]?.endUs ?? source.offsetUs)
    )
    .concat(clipEnd - ranges.at(-1)!.endUs)
  if (remainder.every((duration) => duration === 0)) return { status: 'whole' }
  if (remainder.some((duration) => duration > 0 && duration < MIN_CLIP_US))
    return { status: 'tiny' }
  const layers = [...project.audioClips, ...project.overlays]
  if (
    layers.some((layer) =>
      ranges.some(
        (range) => range.startUs <= layer.startUs && layer.startUs < range.endUs
      )
    )
  )
    return { status: 'layers' }
  return {
    status: 'ready',
    ranges,
    removedUs: ranges.reduce(
      (total, range) => total + range.endUs - range.startUs,
      0
    ),
  }
}

const cutsKeptSpeech = (
  words: readonly TranscriptWord[],
  picked: ReadonlySet<number>,
  ranges: readonly TimeRange[]
) => {
  const kept = (word: TranscriptWord, index: number) =>
    !word.timed || !picked.has(index)
  if (
    words.some((word, i) => i > 0 && !(words[i - 1]!.startUs <= word.startUs))
  )
    return words.some(
      (word, i) =>
        kept(word, i) && ranges.some((range) => overlaps(range, word))
    )
  let at = 0
  return words.some((word, i) => {
    if (!kept(word, i)) return false
    while (at < ranges.length && !(word.startUs < ranges[at]!.endUs)) at++
    return at < ranges.length && overlaps(ranges[at]!, word)
  })
}

const overlaps = (a: TimeRange, b: TimeRange) =>
  a.startUs < Math.max(b.startUs, b.endUs) && b.startUs < a.endUs

export const cutTranscript = (
  project: Project,
  source: TranscriptSource,
  words: readonly TranscriptWord[],
  picked: ReadonlySet<number>,
  newId: () => string
): Project => {
  const plan = planTranscriptCut(project, source, words, picked)
  return plan.status === 'ready'
    ? removeRanges(project, source.clipId, plan.ranges, newId)
    : project
}
