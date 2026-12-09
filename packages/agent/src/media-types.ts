export const MEDIA_TYPES = {
  video: ['mp4', 'm4v', 'mov', 'webm', 'mkv'],
  image: ['jpg', 'jpeg', 'png', 'webp', 'gif', 'avif', 'bmp'],
  audio: ['mp3', 'm4a', 'aac', 'wav', 'ogg', 'opus', 'flac'],
} as const

export const mediaKind = (extension: string) => {
  const normalized = extension.toLowerCase().replace(/^\./, '')
  const kind = (['video', 'image', 'audio'] as const).find((candidate) =>
    MEDIA_TYPES[candidate].some((entry) => entry === normalized)
  )
  return kind ?? null
}
