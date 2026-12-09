export const MEDIA_TYPES = {
  video: ['mp4', 'm4v', 'mov', 'webm', 'mkv'],
  image: ['jpg', 'jpeg', 'png', 'webp', 'gif', 'avif', 'bmp'],
  audio: ['mp3', 'm4a', 'aac', 'wav', 'ogg', 'opus', 'flac'],
} as const

export const MEDIA_MIME_TYPES: Record<string, string> = {
  mp4: 'video/mp4',
  m4v: 'video/x-m4v',
  mov: 'video/quicktime',
  webm: 'video/webm',
  mkv: 'video/x-matroska',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  gif: 'image/gif',
  avif: 'image/avif',
  bmp: 'image/bmp',
  mp3: 'audio/mpeg',
  m4a: 'audio/mp4',
  aac: 'audio/aac',
  wav: 'audio/wav',
  ogg: 'audio/ogg',
  opus: 'audio/opus',
  flac: 'audio/flac',
}

export const SUPPORTED_MEDIA_HINT = Object.values(MEDIA_TYPES).flat().join(', ')

export const mediaKind = (extension: string) => {
  const normalized = extension.toLowerCase().replace(/^\./, '')
  const kind = (['video', 'image', 'audio'] as const).find((candidate) =>
    MEDIA_TYPES[candidate].some((entry) => entry === normalized)
  )
  return kind ?? null
}

export const mediaMimeType = (extension: string) =>
  MEDIA_MIME_TYPES[extension.toLowerCase().replace(/^\./, '')] ??
  'application/octet-stream'
