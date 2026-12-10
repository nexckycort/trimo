import {
  type CompressPlan,
  type CompressSource,
  type CompressTarget,
  compressPlan,
  createProject,
  insertClips,
  MIN_CLIP_US,
  toEngineTimeline,
} from '@trimo/core'
import type { ExportResult } from '@/export/export-job'
import { supportsVideo } from '@/export/export-settings'

export type SourceVideo = CompressSource & {
  file: File
  maxFrameRate: number
  hevc: boolean
}

export const sourceKey = (source: SourceVideo) =>
  `${source.file.name}:${source.file.size}:${source.file.lastModified}`

export async function readVideo(file: File): Promise<SourceVideo | null> {
  const [{ ALL_FORMATS, BlobSource, Input }, { registerHevc }] =
    await Promise.all([import('mediabunny'), import('@trimo/web-engine')])
  await registerHevc()
  const input = new Input({
    formats: ALL_FORMATS,
    source: new BlobSource(file),
  })
  try {
    const video = await input.getPrimaryVideoTrack()
    if (!video) return null
    const [duration, stats, decodable] = await Promise.all([
      video.computeDuration(),
      video.computePacketStats(50),
      video.canDecode(),
    ])
    const durationUs = Math.round(duration * 1e6)
    if (!decodable || durationUs < MIN_CLIP_US) return null
    const source = {
      bytes: file.size,
      durationUs,
      file,
      width: video.displayWidth,
      height: video.displayHeight,
      maxFrameRate: stats.averagePacketRate,
    }
    const settings = compressPlan(source, {
      preset: 'high',
      megabytes: 1,
      hevc: true,
      maxFrameRate: source.maxFrameRate,
    }).options
    const hevc = await supportsVideo(
      'hevc',
      settings.width,
      settings.height,
      settings.fps,
      settings.videoBitrate
    )
    return { ...source, hevc }
  } finally {
    input.dispose()
  }
}

export async function compressVideo(
  source: SourceVideo,
  target: CompressTarget,
  signal: AbortSignal,
  onProgress: (fraction: number) => void
): Promise<ExportResult> {
  const plan: CompressPlan = compressPlan(source, target)
  const original = {
    file: source.file,
    name: source.file.name,
    release: () => Promise.resolve(),
  }
  if (plan.keepsOriginal) return original
  const { exportVideo, releaseExport } = await import('@trimo/web-engine')
  signal.throwIfAborted()
  const id = crypto.randomUUID()
  const name = source.file.name.replace(/\.[^.]+$/, '')
  const project = insertClips(
    createProject({ id, name, now: Date.now() }),
    [
      {
        clipId: crypto.randomUUID(),
        asset: {
          id,
          kind: 'video',
          uri: id,
          durationUs: source.durationUs,
          width: source.width,
          height: source.height,
        },
      },
    ],
    0
  )
  const file = await exportVideo(
    toEngineTimeline(project),
    { [id]: source.file },
    plan.options,
    { signal, onProgress }
  )
  if (file.size >= source.bytes) {
    await releaseExport(file)
    return original
  }
  return {
    file,
    name: `${name}-compressed.mp4`,
    release: () => releaseExport(file),
  }
}
