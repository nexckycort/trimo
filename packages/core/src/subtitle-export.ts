import { type CaptionCue, captionsInOrder } from './captions.ts'
import type { Project } from './project.ts'

export type SubtitleFormat = 'srt' | 'vtt'

export const SUBTITLE_FORMATS: readonly SubtitleFormat[] = ['srt', 'vtt']

export type SubtitleRange = { startUs: number; endUs: number }

export const subtitleCues = (
  project: Project,
  range?: SubtitleRange
): CaptionCue[] =>
  captionsInOrder(project).flatMap((caption) => {
    const startUs = Math.max(caption.startUs, range?.startUs ?? 0)
    const endUs = Math.min(caption.endUs, range?.endUs ?? caption.endUs)
    const text = caption.text.replace(/\r\n?/g, '\n').trim()
    if (text === '' || endUs <= startUs) return []
    const offset = range?.startUs ?? 0
    return [{ text, startUs: startUs - offset, endUs: endUs - offset }]
  })

export const formatSubtitles = (
  cues: readonly CaptionCue[],
  format: SubtitleFormat
) => {
  const body = cues
    .map((cue, index) => {
      const timing = `${timestamp(cue.startUs, format)} --> ${timestamp(cue.endUs, format)}`
      const text = cueText(cue.text, format)
      return format === 'srt'
        ? `${index + 1}\n${timing}\n${text}`
        : `${timing}\n${text}`
    })
    .join('\n\n')
  if (format === 'srt') return body === '' ? '' : `${body}\n`
  return body === '' ? 'WEBVTT\n' : `WEBVTT\n\n${body}\n`
}

const timestamp = (us: number, format: SubtitleFormat) => {
  const ms = Math.round(us / 1000)
  const hours = Math.floor(ms / 3_600_000)
  const minutes = Math.floor((ms % 3_600_000) / 60_000)
  const seconds = Math.floor((ms % 60_000) / 1000)
  const separator = format === 'srt' ? ',' : '.'
  return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}${separator}${pad(ms % 1000, 3)}`
}

const pad = (value: number, length = 2) => String(value).padStart(length, '0')

const cueText = (text: string, format: SubtitleFormat) => {
  const lines = text.split('\n').map((line) => line.trim())
  const kept = lines.filter((line, index) => line !== '' || index === 0)
  if (format === 'srt') return kept.join('\n')
  return kept
    .map((line) =>
      line
        .replaceAll('&', '&amp;')
        .replaceAll('<', '&lt;')
        .replaceAll('-->', '--&gt;')
    )
    .join('\n')
}
