import {
  createProject,
  defaultExportSettings,
  insertClips,
  setClipSpeed,
  toExportRequest,
} from '@trimo/core'
import {
  ALL_FORMATS,
  AudioSampleSink,
  BlobSource,
  Input,
  VideoSampleSink,
} from 'mediabunny'
import { exportVideo, releaseExport, type ExportFormat } from '../src/index.ts'

const CLIPS = 10
const CLIP_DURATION_US = 4_000_000
const SIZE = { width: 1920, height: 1080 }

async function inspect(file: File) {
  const input = new Input({
    formats: ALL_FORMATS,
    source: new BlobSource(file),
  })
  try {
    const [video, audio] = await Promise.all([
      input.getPrimaryVideoTrack(),
      input.getPrimaryAudioTrack(),
    ])
    if (!audio) throw new Error('Export has no audio track')
    const [duration, audioDuration, audioCodec] = await Promise.all([
      input.computeDuration(),
      audio.computeDuration(),
      audio.getCodecParameterString(),
    ])
    const sample = await new AudioSampleSink(audio).getSample(0.5)
    if (!sample) throw new Error('Export has no decodable audio')
    const pcm = new Float32Array(sample.numberOfFrames)
    try {
      sample.copyTo(pcm, { format: 'f32-planar', planeIndex: 0 })
    } finally {
      sample.close()
    }
    if (!pcm.some((value) => Math.abs(value) > 0.01))
      throw new Error('Exported audio is unexpectedly silent')
    if (!video) return { duration, audioDuration, audioCodec }
    const { packetCount: frames } = await video.computePacketStats()
    const picture = await new VideoSampleSink(video).getSample(0.5)
    if (!picture) throw new Error('Export has no decodable video')
    const canvas = new OffscreenCanvas(16, 16)
    const context = canvas.getContext('2d')!
    try {
      picture.draw(context, 0, 0, canvas.width, canvas.height)
    } finally {
      picture.close()
    }
    if (
      !context
        .getImageData(0, 0, 16, 16)
        .data.some((value, index) => index % 4 !== 3 && value > 16)
    )
      throw new Error('Composited video is black')
    const [videoDuration, videoCodec] = await Promise.all([
      video.computeDuration(),
      video.getCodecParameterString(),
    ])
    return {
      duration,
      frames,
      width: video.displayWidth,
      height: video.displayHeight,
      videoDuration,
      videoCodec,
      audioDuration,
      audioCodec,
    }
  } finally {
    input.dispose()
  }
}

export async function benchmarkExport() {
  const entries = Array.from({ length: CLIPS }, (_, index) => {
    const id = `bench-${String(index + 1).padStart(2, '0')}`
    return {
      clipId: id,
      asset: {
        id,
        uri: `/${id}.mp4`,
        kind: 'video' as const,
        durationUs: CLIP_DURATION_US,
        ...SIZE,
      },
    }
  })
  const project = insertClips(
    createProject({ id: 'bench-simple', name: 'Bench simple', now: 0 }),
    entries,
    0
  )
  const request = toExportRequest(project, defaultExportSettings(project))
  const started = performance.now()
  let format: ExportFormat | undefined
  const file = await exportVideo(request.timeline, {}, request.options, {
    onFormat: (result) => {
      format = result
    },
  })
  const wallTimeMs = performance.now() - started
  try {
    const media = await inspect(file)
    if (
      media.frames !== 1200 ||
      media.width !== SIZE.width ||
      media.height !== SIZE.height ||
      !media.videoCodec?.startsWith('avc1.') ||
      media.videoDuration !== 40 ||
      Math.abs(media.audioDuration - media.videoDuration) > 1 / 48_000
    )
      throw new Error(`Unexpected export output: ${JSON.stringify(media)}`)
    return {
      options: request.options,
      format,
      wallTimeMs,
      realtime: (media.duration * 1000) / wallTimeMs,
      bytes: file.size,
      ...media,
    }
  } finally {
    await releaseExport(file)
  }
}

export async function checkAudioExport() {
  const project = insertClips(
    createProject({ id: 'bench', name: 'Bench', now: 0 }),
    [
      {
        clipId: 'clip',
        asset: {
          id: 'original',
          uri: '/bench-01.mp4',
          kind: 'video',
          durationUs: CLIP_DURATION_US,
          ...SIZE,
        },
      },
    ],
    0
  )
  const request = toExportRequest(project, {
    ...defaultExportSettings(project),
    audioOnly: true,
  })
  const original = await fetch('/bench-01.mp4')
  if (!original.ok)
    throw new Error(
      'Missing bench-simple originals. Run scripts/bench/make-project.ts'
    )
  const sources = { '/bench-01.mp4': await original.blob() }
  const controller = new AbortController()
  await exportVideo(request.timeline, sources, request.options, {
    signal: controller.signal,
    onProgress: () => controller.abort(),
  }).then(
    () => {
      throw new Error('Expected cancellation')
    },
    (error: unknown) => {
      if (error !== controller.signal.reason) throw error
    }
  )
  const root = await navigator.storage.getDirectory()
  const exports = await root.getDirectoryHandle('exports')
  if (!(await exports.keys().next()).done)
    throw new Error('Canceled export left a file in OPFS')
  const accelerated = toExportRequest(setClipSpeed(project, 'clip', 2), {
    ...defaultExportSettings(project),
    audioOnly: true,
  })
  const file = await exportVideo(
    accelerated.timeline,
    sources,
    accelerated.options
  )
  try {
    const media = await inspect(file)
    if (media.frames !== undefined || Math.abs(media.duration - 2) > 1 / 48_000)
      throw new Error(`Unexpected audio-only output: ${JSON.stringify(media)}`)
    return { name: file.name, cancellationCleanedUp: true, ...media }
  } finally {
    await releaseExport(file)
  }
}
