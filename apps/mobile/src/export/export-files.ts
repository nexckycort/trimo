import {
  archiveMediaName,
  type ExportSettings,
  exportKind,
  formatSubtitles,
  isGalleryUri,
  type Project,
  type SubtitleFormat,
  subtitleCues,
  toEngineTimeline,
  toFcpxml,
} from '@trimo/core'

export type ExportContainer = 'mp4' | 'm4a' | 'wav' | 'gif' | 'fcpxml'

export type ExportFileType = ExportContainer | SubtitleFormat

export type ExportFileKind = {
  extension: ExportFileType
  mimeType: string
  UTI: string
}

const FILE_KINDS: Record<ExportFileType, ExportFileKind> = {
  mp4: { extension: 'mp4', mimeType: 'video/mp4', UTI: 'public.mpeg-4' },
  m4a: { extension: 'm4a', mimeType: 'audio/mp4', UTI: 'public.mpeg-4-audio' },
  wav: {
    extension: 'wav',
    mimeType: 'audio/wav',
    UTI: 'com.microsoft.waveform-audio',
  },
  gif: { extension: 'gif', mimeType: 'image/gif', UTI: 'com.compuserve.gif' },
  fcpxml: {
    extension: 'fcpxml',
    mimeType: 'application/xml',
    UTI: 'public.xml',
  },
  srt: {
    extension: 'srt',
    mimeType: 'application/x-subrip',
    UTI: 'public.text',
  },
  vtt: { extension: 'vtt', mimeType: 'text/vtt', UTI: 'public.text' },
}

export const fileKind = (type: ExportFileType) => FILE_KINDS[type]

export const containerOf = (settings: ExportSettings): ExportContainer => {
  const kind = exportKind(settings)
  if (kind === 'audio') return settings.audioContainer
  return kind === 'video' ? 'mp4' : kind
}

export type TextFile = { name: string; text: string; type: ExportFileType }

export const baseNameOf = (fileUri: string) => {
  const name = fileUri.slice(fileUri.lastIndexOf('/') + 1)
  const dot = name.lastIndexOf('.')
  return dot > 0 ? name.slice(0, dot) : name
}

export const safeFileName = (name: string, fallback: string) =>
  name.replace(/[\\/:*?"<>|\p{Cc}]+/gu, '-').trim() || fallback

export const subtitleFiles = (
  project: Project,
  formats: readonly SubtitleFormat[],
  base: string
): TextFile[] => {
  const cues = subtitleCues(project)
  if (cues.length === 0) return []
  return formats.map((format) => ({
    name: `${base}.${format}`,
    text: formatSubtitles(cues, format),
    type: format,
  }))
}

export const fcpxmlFile = (project: Project, base: string): TextFile => {
  const names = new Map(
    Object.values(project.assets)
      .filter((asset) => isGalleryUri(asset.uri))
      .map((asset) => [asset.uri, archiveMediaName(asset)])
  )
  return {
    name: `${base}.fcpxml`,
    text: toFcpxml(toEngineTimeline(project), {
      name: base,
      mediaName: (uri) => names.get(uri) ?? uri.slice(uri.lastIndexOf('/') + 1),
    }),
    type: 'fcpxml',
  }
}
