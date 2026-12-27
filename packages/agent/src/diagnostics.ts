import {
  decorationAspect,
  decorationOf,
  evaluateTextPlacement,
  layoutClips,
  projectEndUs,
  transformAtOffset,
  type Project,
} from '@trimo/core'
import { AgentError } from './errors.ts'
import { sampleTimes, type TimeRange } from './sample-times.ts'

export const keyframes = (
  project: Project,
  range: TimeRange,
  layerId?: string
) => {
  const clips = layoutClips(project.clips)
  const layers = [
    ...clips.map((item) => ({ ...item, kind: 'clip', endUs: item.endUs })),
    ...project.overlays.map((item) => ({
      ...item,
      kind: 'overlay',
      endUs: item.startUs + item.outUs - item.inUs,
    })),
    ...project.texts.map((item) => ({ ...item, kind: 'text' })),
  ]
  return layers
    .filter(
      (item) =>
        (!layerId || item.id === layerId) &&
        item.startUs < range.endUs &&
        item.endUs > range.startUs
    )
    .map((item) => ({
      id: item.id,
      kind: item.kind,
      startUs: item.startUs,
      endUs: item.endUs,
      keyframes: item.keyframes,
      samples: sampleTimes(
        {
          startUs: Math.max(item.startUs, range.startUs),
          endUs: Math.min(item.endUs, range.endUs),
        },
        8
      ).map((timeUs) => ({
        timeUs,
        value:
          'transform' in item
            ? transformAtOffset(item, timeUs - item.startUs)
            : evaluateTextPlacement(item, timeUs),
      })),
    }))
}

export function layoutDiagnostics(project: Project, range: TimeRange) {
  const issues: { timeUs: number; code: string; ids: string[] }[] = []
  const boundaries = [
    ...sampleTimes(range, 24),
    ...project.texts.flatMap((t) => [
      t.startUs,
      t.endUs - 1,
      ...t.keyframes.map((k) => t.startUs + k.offsetUs),
    ]),
    ...project.overlays.flatMap((t) => [
      t.startUs,
      t.startUs + t.outUs - t.inUs - 1,
      ...t.keyframes.map((k) => t.startUs + k.offsetUs),
    ]),
  ]
  const inRange = [
    ...new Set(boundaries.filter((t) => t >= range.startUs && t < range.endUs)),
  ].sort((a, b) => a - b)
  const times = inRange.slice(0, 512)
  const aspect = project.canvas.width / project.canvas.height
  for (const [index, timeUs] of times.entries()) {
    const boxes = [
      ...project.texts
        .filter((t) => timeUs >= t.startUs && timeUs < t.endUs)
        .map((t) => {
          const p = evaluateTextPlacement(t, timeUs)
          const lines = t.text.split('\n')
          const decoration = decorationOf(t)
          return {
            id: t.id,
            x: p.x,
            y: p.y,
            block: t.block,
            w:
              ((decoration
                ? decorationAspect(decoration)
                : Math.max(...lines.map((l) => l.length)) * 0.55) *
                p.size) /
              aspect,
            h: lines.length * p.size * 1.2,
            rotation: t.rotation ?? 0,
          }
        }),
      ...project.overlays
        .filter(
          (t) => timeUs >= t.startUs && timeUs < t.startUs + t.outUs - t.inUs
        )
        .flatMap((t) => {
          const p = transformAtOffset(t, timeUs - t.startUs),
            a = project.assets[t.assetId]
          if (!a || !a.width || !a.height || p.opacity === 0) return []
          const ratio = a.width / a.height / aspect
          return [
            {
              id: t.id,
              block: undefined,
              x: p.x,
              y: p.y,
              w: Math.min(1, ratio) * p.scale,
              h: Math.min(1, 1 / ratio) * p.scale,
              rotation: p.rotation,
            },
          ]
        }),
    ].map((b) => {
      const r = (b.rotation * Math.PI) / 180,
        c = Math.abs(Math.cos(r)),
        s = Math.abs(Math.sin(r))
      const w = b.w * c + (b.h * s) / aspect,
        h = b.h * c + b.w * s * aspect
      return {
        ...b,
        left: b.x - w / 2,
        right: b.x + w / 2,
        top: b.y - h / 2,
        bottom: b.y + h / 2,
      }
    })
    for (const [i, b] of boxes.entries()) {
      if (b.left < 0 || b.top < 0 || b.right > 1 || b.bottom > 1)
        issues.push({ timeUs, code: 'possible_outside_canvas', ids: [b.id] })
      for (const a of boxes.slice(0, i))
        if (
          (a.block === undefined || a.block !== b.block) &&
          a.left < b.right &&
          b.left < a.right &&
          a.top < b.bottom &&
          b.top < a.bottom
        )
          issues.push({ timeUs, code: 'possible_overlap', ids: [a.id, b.id] })
      if (issues.length >= 300)
        return {
          issues: issues.slice(0, 300),
          sampledTimes: index + 1,
          approximate: true,
          truncated: true,
        }
    }
  }
  return {
    issues,
    sampledTimes: times.length,
    approximate: true,
    truncated: inRange.length > 512,
  }
}

export function validateProject(
  project: Project,
  missing: Readonly<Record<string, true>>
) {
  const issues: { code: string; id?: string; detail?: string }[] = []
  const duration = projectEndUs(project)
  if (!duration) issues.push({ code: 'empty_timeline' })
  for (const item of [
    ...project.clips,
    ...project.overlays,
    ...project.audioClips,
  ]) {
    const asset = project.assets[item.assetId]
    if (!asset || missing[item.assetId])
      issues.push({ code: 'missing_media', id: item.id, detail: item.assetId })
    else if (asset.kind !== 'image' && item.outUs > asset.durationUs)
      issues.push({ code: 'source_out_of_range', id: item.id })
    if (
      'keyframes' in item &&
      item.keyframes.some(
        (k) =>
          k.offsetUs < 0 ||
          k.offsetUs >
            (item.outUs - item.inUs) / ('speed' in item ? (item.speed ?? 1) : 1)
      )
    )
      issues.push({ code: 'keyframe_out_of_range', id: item.id })
    if (
      'reversed' in item &&
      item.reversed &&
      (!project.assets[item.reversed.assetId] || missing[item.reversed.assetId])
    )
      issues.push({ code: 'missing_reversed_media', id: item.id })
    if (
      'cutout' in item &&
      item.cutout &&
      (!project.assets[item.cutout.matteAssetId] ||
        missing[item.cutout.matteAssetId])
    )
      issues.push({ code: 'missing_matte', id: item.id })
  }
  for (const t of project.texts)
    if (!t.text.trim()) issues.push({ code: 'empty_text', id: t.id })
  return {
    valid: issues.length === 0,
    durationUs: duration,
    issues,
    ...(duration > 0 && {
      layout: layoutDiagnostics(project, { startUs: 0, endUs: duration }),
    }),
  }
}

export const projectTimeRange = (
  project: Project,
  input: Partial<TimeRange>
) => {
  const duration = projectEndUs(project),
    startUs = input.startUs ?? 0,
    endUs = input.endUs ?? duration
  if (startUs < 0 || endUs <= startUs || endUs > duration)
    throw new AgentError(
      'bad_request',
      'Expected 0 <= startUs < endUs <= project duration'
    )
  return { startUs, endUs }
}
