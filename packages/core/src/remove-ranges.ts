import type { Clip, Project } from './project.ts'
import {
  clipDurationUs,
  layoutClips,
  MIN_CLIP_US,
  type PlacedClip,
  shiftKeyframes,
  sourceTimeUs,
  transitionDurationUs,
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
  return removeClipRanges(
    project,
    (_, at) => (at === index ? ranges : []),
    newId
  )
}

export const removeClipRanges = (
  project: Project,
  rangesOf: (clip: PlacedClip, index: number) => readonly TimeRange[],
  newId: () => string
): Project => {
  const placed = layoutClips(project.clips)
  const kept = placed.map((clip, at) => spansToKeep(clip, rangesOf(clip, at)))
  if (kept.every((spans) => spans === null)) return project
  const clips = project.clips.flatMap((clip, at) => {
    const spans = kept[at]
    return spans
      ? spans.map((span, j) => piece(clip, span, j, spans, newId))
      : [clip]
  })
  const map = projectTimeMap(clipCuts(placed, kept, layoutClips(clips)))
  return {
    ...project,
    clips,
    texts: project.texts.flatMap((text) => {
      const moved = map.span(text.startUs, text.endUs)
      if (!moved) return []
      const wordStartsUs = text.wordStartsUs?.map(
        (offsetUs) => map.start(text.startUs + offsetUs) - moved.startUs
      )
      return [{ ...text, ...moved, ...(wordStartsUs && { wordStartsUs }) }]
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
        const moved = map.span(filter.startUs, filter.endUs)
        return moved ? [{ ...filter, ...moved }] : []
      }),
    }),
  }
}

const spansToKeep = (clip: PlacedClip, ranges: readonly TimeRange[]) => {
  if (ranges.length === 0) return null
  const durationUs = clipDurationUs(clip)
  const spans = keptSpans(
    durationUs,
    ranges.map((range) => ({
      startUs: range.startUs - clip.startUs,
      endUs: range.endUs - clip.startUs,
    }))
  )
  const untouched = spans[0]?.fromUs === 0 && spans[0].toUs === durationUs
  return spans.length === 0 || untouched ? null : spans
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

const clipCuts = (
  placed: readonly PlacedClip[],
  kept: readonly (readonly Span[] | null)[],
  placedAfter: readonly PlacedClip[]
) => {
  let firstPiece = 0
  let shiftUs = 0
  return placed.flatMap((clip, at) => {
    const spans = kept[at]
    const from = firstPiece
    firstPiece += spans?.length ?? 1
    if (!spans) return []
    const pieces = placedAfter.slice(from, firstPiece)
    const last = pieces.at(-1)!
    const nextStartUs = last.endUs - transitionDurationUs(last, placed[at + 1])
    const cut = {
      ...timeMap(
        clip.startUs + shiftUs,
        clip.endUs + shiftUs,
        spans,
        pieces.map((moved) => moved.startUs),
        nextStartUs - (clip.endUs + shiftUs - clip.transitionUs)
      ),
      originalEndUs: clip.endUs,
      shiftUs,
    }
    shiftUs = nextStartUs - (clip.endUs - clip.transitionUs)
    return [cut]
  })
}

type ClipCut = ReturnType<typeof clipCuts>[number]

const projectTimeMap = (cuts: readonly ClipCut[]) => {
  const enter = (timeUs: number) => {
    let low = 0
    let high = cuts.length - 1
    while (low < high) {
      const middle = (low + high) >>> 1
      if (cuts[middle]!.originalEndUs < timeUs) low = middle + 1
      else high = middle
    }
    return { at: low, timeUs: timeUs + cuts[low]!.shiftUs }
  }
  const follow = (at: number, timeUs: number): number => {
    const cut = cuts[at]
    if (!cut || timeUs < cut.startUs) return timeUs
    return follow(at + 1, cut.start(timeUs))
  }
  const removes = (at: number, timeUs: number): boolean => {
    const cut = cuts[at]
    if (!cut || timeUs < cut.startUs) return false
    return cut.removes(timeUs) || removes(at + 1, cut.start(timeUs))
  }
  return {
    start: (timeUs: number) => {
      const entry = enter(timeUs)
      return follow(entry.at, entry.timeUs)
    },
    span: (fromUs: number, toUs: number) => {
      const entry = enter(fromUs)
      let startUs = entry.timeUs
      let endUs = toUs + cuts[entry.at]!.shiftUs
      for (let at = entry.at; at < cuts.length; at++) {
        const cut = cuts[at]!
        if (endUs <= cut.startUs) break
        startUs = cut.start(startUs)
        endUs = cut.end(endUs)
        if (endUs <= startUs) return null
      }
      return { startUs, endUs }
    },
    removes: (timeUs: number) => {
      const entry = enter(timeUs)
      return removes(entry.at, entry.timeUs)
    },
  }
}

const timeMap = (
  startUs: number,
  endUs: number,
  spans: readonly Span[],
  newStarts: readonly number[],
  afterShift: number
) => {
  const segments = spans.map((span, at) => ({
    from: startUs + span.fromUs,
    to: startUs + span.toUs,
    shift: newStarts[at]! - (startUs + span.fromUs),
  }))
  const first = segments[0]!
  const last = segments.at(-1)!
  return {
    startUs,
    start: (timeUs: number) => {
      if (timeUs < startUs) return timeUs
      if (timeUs >= endUs) return timeUs + afterShift
      const hit = segments.find((s) => timeUs >= s.from && timeUs < s.to)
      if (hit) return timeUs + hit.shift
      const next = segments.find((s) => s.from > timeUs) ?? {
        from: last.to,
        shift: last.shift,
      }
      return next.from + next.shift
    },
    end: (timeUs: number) => {
      if (timeUs <= startUs) return timeUs
      if (timeUs > endUs) return timeUs + afterShift
      const hit = segments.find((s) => timeUs > s.from && timeUs <= s.to)
      if (hit) return timeUs + hit.shift
      const before = segments.findLast((s) => s.to < timeUs) ?? {
        to: first.from,
        shift: first.shift,
      }
      return before.to + before.shift
    },
    removes: (timeUs: number) =>
      timeUs >= startUs &&
      timeUs <= endUs &&
      !segments.some((s) => timeUs >= s.from && timeUs <= s.to),
  }
}
