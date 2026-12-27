import type { Clip, Project } from './project.ts'
import {
  keptSpans,
  removedSpans,
  removeClipRanges,
  type TimeRange,
} from './remove-ranges.ts'
import { clipDurationUs, layoutClips, type PlacedClip } from './timeline.ts'

export const DEFAULT_SILENCE_THRESHOLD_DBFS = -45
export const DEFAULT_SILENCE_MIN_US = 300_000
export const DEFAULT_SILENCE_PADDING_US = 100_000
export const MIN_REMOVED_US = 50_000

export type SilenceCutInput = {
  silences: Readonly<Record<string, readonly TimeRange[]>>
  paddingUs: number
  clipIds?: readonly string[]
}

export const silenceWindows = (clips: readonly Clip[]) =>
  Array.from(
    clips
      .reduce((windows, clip) => {
        const known = windows.get(clip.assetId)
        return windows.set(clip.assetId, {
          assetId: clip.assetId,
          fromUs: Math.min(known?.fromUs ?? clip.inUs, clip.inUs),
          toUs: Math.max(known?.toUs ?? clip.outUs, clip.outUs),
        })
      }, new Map<string, { assetId: string; fromUs: number; toUs: number }>())
      .values()
  )

export const silenceRanges = (
  clip: PlacedClip,
  silences: readonly TimeRange[],
  paddingUs: number
): TimeRange[] =>
  silences.flatMap((silence) => {
    const startsInside = silence.startUs > clip.inUs
    const endsInside = silence.endUs < clip.outUs
    const fromUs = Math.max(
      clip.inUs,
      silence.startUs + (startsInside ? paddingUs : 0)
    )
    const toUs = Math.min(
      clip.outUs,
      silence.endUs - (endsInside ? paddingUs : 0)
    )
    if (toUs - fromUs < MIN_REMOVED_US * clip.speed) return []
    const offsets = [fromUs, toUs].map((sourceUs) =>
      Math.round(
        (clip.reversed ? clip.outUs - sourceUs : sourceUs - clip.inUs) /
          clip.speed
      )
    )
    return [
      {
        startUs: clip.startUs + Math.min(...offsets),
        endUs: clip.startUs + Math.max(...offsets),
      },
    ]
  })

export const removeSilences = (
  project: Project,
  input: SilenceCutInput,
  newId: () => string
): Project => {
  const clipIds = input.clipIds ?? project.clips.map((clip) => clip.id)
  const positions = new Map(project.clips.map((clip, at) => [clip.id, at]))
  const inOrder = clipIds.every(
    (id, at) =>
      at === 0 ||
      (positions.get(id) ?? -1) > (positions.get(clipIds[at - 1]!) ?? Infinity)
  )
  return (inOrder ? [clipIds] : clipIds.map((id) => [id])).reduce(
    (current, pass) => {
      const targets = new Set(pass)
      return removeClipRanges(
        current,
        (clip) => {
          const silences = targets.has(clip.id) && input.silences[clip.assetId]
          return silences ? silenceRanges(clip, silences, input.paddingUs) : []
        },
        newId
      )
    },
    project
  )
}

export const silencePlan = (project: Project, input: SilenceCutInput) => {
  const targets = new Set(input.clipIds ?? project.clips.map((c) => c.id))
  const removed = layoutClips(project.clips).flatMap((placed) => {
    const silences = input.silences[placed.assetId]
    if (!targets.has(placed.id) || !silences) return []
    const durationUs = clipDurationUs(placed)
    const kept = keptSpans(
      durationUs,
      silenceRanges(placed, silences, input.paddingUs).map((range) => ({
        startUs: range.startUs - placed.startUs,
        endUs: range.endUs - placed.startUs,
      }))
    )
    return kept.length === 0 ? [] : removedSpans(durationUs, kept)
  })
  return {
    count: removed.length,
    removedUs: removed.reduce(
      (total, span) => total + span.toUs - span.fromUs,
      0
    ),
  }
}
