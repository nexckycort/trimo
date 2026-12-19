import type { MediaProbe } from './imported-media'

export const probeMedia = (
  file: File,
  options: { platformCodecsOnly?: boolean } = {}
): Promise<MediaProbe | null> =>
  (file.type.startsWith('image/')
    ? probeImage(file)
    : probeAv(file, options.platformCodecsOnly)
  ).catch(() => null)

const probeImage = async (file: File): Promise<MediaProbe> => {
  const bitmap = await createImageBitmap(file)
  const probe = {
    kind: 'image' as const,
    width: bitmap.width,
    height: bitmap.height,
  }
  bitmap.close()
  return probe
}

const probeAv = async (
  file: File,
  platformCodecsOnly?: boolean
): Promise<MediaProbe | null> => {
  const { ALL_FORMATS, BlobSource, Input } = await import('mediabunny')
  if (!platformCodecsOnly) {
    const { registerHevc } = await import('@trimo/web-engine')
    await registerHevc()
  }
  const input = new Input({
    formats: ALL_FORMATS,
    source: new BlobSource(file),
  })
  try {
    const [video, audio] = await Promise.all([
      input.getPrimaryVideoTrack(),
      input.getPrimaryAudioTrack(),
    ])
    if (video)
      return {
        kind: 'video',
        durationUs: (await video.computeDuration()) * 1_000_000,
        width: video.displayWidth,
        height: video.displayHeight,
        rotation: video.rotation,
        codec: video.codec,
        canDecode: await video.canDecode(),
        hasAudio: audio !== null && (await audio.canDecode()),
      }
    if (audio)
      return {
        kind: 'audio',
        durationUs: (await audio.computeDuration()) * 1_000_000,
        codec: audio.codec,
        canDecode: await audio.canDecode(),
      }
    return null
  } finally {
    input.dispose()
  }
}
