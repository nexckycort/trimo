import type { Clip, Project } from './project.ts'
import {
  clipDurationUs,
  layoutClips,
  MIN_CLIP_US,
  type PlacedClip,
  shiftKeyframes,
  sourceTimeUs,
} from './timeline.ts'

export type TimeRange = { startUs: number; endUs: number }

type Span = { fromUs: number; toUs: number }

export const keptSpans = (
  durationUs: number,
  ranges: readonly TimeRange[]
): Span[] =>
  complement(
    durationUs,
    ranges
      .map((range) => ({
        fromUs: Math.max(0, Math.round(range.startUs)),
        toUs: Math.min(durationUs, Math.round(range.endUs)),
      }))
      .filter((span) => span.toUs > span.fromUs)
      .sort((a, b) => a.fromUs - b.fromUs)
      .reduce<Span[]>((merged, span) => {
        const last = merged.at(-1)
        if (!last || span.fromUs > last.toUs) return merged.concat(span)
        return merged
          .slice(0, -1)
          .concat({ fromUs: last.fromUs, toUs: Math.max(last.toUs, span.toUs) })
      }, [])
  ).filter((span) => span.toUs - span.fromUs >= MIN_CLIP_US)

export const removedSpans = (durationUs: number, kept: readonly Span[]) =>
  complement(durationUs, kept).filter((span) => span.toUs > span.fromUs)

const complement = (durationUs: number, spans: readonly Span[]): Span[] => {
  const bounds = [0, ...spans.flatMap((s) => [s.fromUs, s.toUs]), durationUs]
  return Array.from({ length: spans.length + 1 }, (_, at) => ({
    fromUs: bounds[2 * at]!,
    toUs: bounds[2 * at + 1]!,
  }))
}

export const removeRanges = (
  project: Project,
  clipId: string,
  ranges: readonly TimeRange[],
  newId: () => string
): Project => {
  const index = project.clips.findIndex((clip) => clip.id === clipId)
  const placed = layoutClips(project.clips)[index]
  if (!placed) return project
  const durationUs = clipDurationUs(placed)
  const spans = keptSpans(
    durationUs,
    ranges.map((range) => ({
      startUs: range.startUs - placed.startUs,
      endUs: range.endUs - placed.startUs,
    }))
  )
  const untouched = spans[0]?.fromUs === 0 && spans[0].toUs === durationUs
  if (spans.length === 0 || untouched) return project
  const clips = project.clips.flatMap((clip, at) =>
    at === index
      ? spans.map((span, j) => piece(clip, span, j, spans, newId))
      : [clip]
  )
  const placedAfter = layoutClips(clips)
  const map = timeMap(
    placed,
    spans,
    spans.map((_, j) => placedAfter[index + j]!.startUs),
    placedAfter[index + spans.length - 1]!
  )
  return {
    ...project,
    clips,
    texts: project.texts.flatMap((text) => {
      const startUs = map.start(text.startUs)
      const endUs = map.end(text.endUs)
      if (endUs <= startUs) return []
      const wordStartsUs = text.wordStartsUs?.map(
        (offsetUs) => map.start(text.startUs + offsetUs) - startUs
      )
      return [
        { ...text, startUs, endUs, ...(wordStartsUs && { wordStartsUs }) },
      ]
    }),
    audioClips: project.audioClips.map((clip) => ({
      ...clip,
      startUs: map.start(clip.startUs),
    })),
    overlays: project.overlays.map((overlay) => ({
      ...overlay,
      startUs: map.start(overlay.startUs),
    })),
    markers: project.markers.flatMap((marker) =>
      map.removes(marker.timeUs)
        ? []
        : [{ ...marker, timeUs: map.start(marker.timeUs) }]
    ),
    ...(project.filters && {
      filters: project.filters.flatMap((filter) => {
        const startUs = map.start(filter.startUs)
        const endUs = map.end(filter.endUs)
        return endUs > startUs ? [{ ...filter, startUs, endUs }] : []
      }),
    }),
  }
}

const piece = (
  clip: Clip,
  span: Span,
  at: number,
  spans: readonly Span[],
  newId: () => string
): Clip => {
  const durationUs = clipDurationUs(clip)
  const last = at === spans.length - 1
  const edge = (offsetUs: number) => {
    if (offsetUs === 0) return clip.reversed ? clip.outUs : clip.inUs
    if (offsetUs === durationUs) return clip.reversed ? clip.inUs : clip.outUs
    return sourceTimeUs(clip, offsetUs)
  }
  const from = edge(span.fromUs)
  const to = edge(span.toUs)
  return {
    ...clip,
    id: at === 0 ? clip.id : newId(),
    inUs: Math.min(from, to),
    outUs: Math.max(from, to),
    keyframes: shiftKeyframes(clip.keyframes, span.fromUs),
    fadeInUs: at === 0 ? clip.fadeInUs : 0,
    fadeOutUs: last ? clip.fadeOutUs : 0,
    ...(!last && clip.transition ? { transition: null } : {}),
    ...(at > 0 && clip.animIn ? { animIn: null } : {}),
    ...(!last && clip.animOut ? { animOut: null } : {}),
  }
}

const timeMap = (
  placed: PlacedClip,
  spans: readonly Span[],
  newStarts: readonly number[],
  newLast: PlacedClip
) => {
  const segments = spans.map((span, at) => ({
    from: placed.startUs + span.fromUs,
    to: placed.startUs + span.toUs,
    shift: newStarts[at]! - (placed.startUs + span.fromUs),
  }))
  const first = segments[0]!
  const last = segments.at(-1)!
  const afterShift =
    newLast.endUs - newLast.transitionUs - (placed.endUs - placed.transitionUs)
  return {
    start: (timeUs: number) => {
      if (timeUs < placed.startUs) return timeUs
      if (timeUs >= placed.endUs) return timeUs + afterShift
      const hit = segments.find((s) => timeUs >= s.from && timeUs < s.to)
      if (hit) return timeUs + hit.shift
      const next = segments.find((s) => s.from > timeUs) ?? {
        from: last.to,
        shift: last.shift,
      }
      return next.from + next.shift
    },
    end: (timeUs: number) => {
      if (timeUs <= placed.startUs) return timeUs
      if (timeUs > placed.endUs) return timeUs + afterShift
      const hit = segments.find((s) => timeUs > s.from && timeUs <= s.to)
      if (hit) return timeUs + hit.shift
      const before = segments.findLast((s) => s.to < timeUs) ?? {
        to: first.from,
        shift: first.shift,
      }
      return before.to + before.shift
    },
    removes: (timeUs: number) =>
      timeUs >= placed.startUs &&
      timeUs <= placed.endUs &&
      !segments.some((s) => timeUs >= s.from && timeUs <= s.to),
  }
}
