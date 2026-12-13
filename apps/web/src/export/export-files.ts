import {
  formatSubtitles,
  type Project,
  type SubtitleFormat,
  subtitleCues,
  toEngineTimeline,
  toFcpxml,
} from '@trimo/core'

export type ExportContainer = 'mp4' | 'm4a' | 'wav' | 'gif' | 'fcpxml'

export type ExportFile = { name: string; file: Blob; mime: string }

const MIME: Record<ExportContainer, string> = {
  mp4: 'video/mp4',
  m4a: 'audio/mp4',
  wav: 'audio/wav',
  gif: 'image/gif',
  fcpxml: 'application/xml',
}

export const containerMime = (container: ExportContainer) => MIME[container]

export const exportBaseName = (name: string, untitled: string) =>
  name.replace(/[\\/:*?"<>|\p{Cc}]+/gu, '-').trim() || untitled

export const subtitleFiles = (
  project: Project,
  formats: readonly SubtitleFormat[],
  base: string,
  range?: { startUs: number; endUs: number }
): ExportFile[] => {
  const cues = subtitleCues(project, range)
  if (cues.length === 0) return []
  return formats.map((format) => ({
    name: `${base}.${format}`,
    file: new Blob([formatSubtitles(cues, format)], {
      type: format === 'srt' ? 'application/x-subrip' : 'text/vtt',
    }),
    mime: format === 'srt' ? 'application/x-subrip' : 'text/vtt',
  }))
}

export const fcpxmlFile = (project: Project, base: string): ExportFile => {
  const xml = toFcpxml(toEngineTimeline(project), {
    name: base,
    mediaName: (uri) => uri.slice(uri.lastIndexOf('/') + 1),
  })
  return {
    name: `${base}.fcpxml`,
    file: new Blob([xml], { type: MIME.fcpxml }),
    mime: MIME.fcpxml,
  }
}
