import type { Asset, RecorderQuality } from '@trimo/core'
import { toAsset } from '@/media/imported-media'
import { probeMedia } from '@/media/probe'
import {
  directory,
  readFile,
  removeFile,
  requestPersistence,
} from '@/storage/opfs'
import { qualityConstraints, qualityShortfall } from './camera-quality'

const CHUNK_BYTES = 1024 * 1024

export const openCamera = async (
  deviceId: string | null,
  quality: RecorderQuality
) => {
  const target = deviceId ? { deviceId: { exact: deviceId } } : {}
  const sized = { ...target, ...qualityConstraints(quality) }
  const stream = await navigator.mediaDevices
    .getUserMedia({ video: sized, audio: true })
    .catch(() => navigator.mediaDevices.getUserMedia({ video: sized }))
    .catch(() => navigator.mediaDevices.getUserMedia({ video: target }))
  const settings = stream.getVideoTracks()[0]?.getSettings() ?? {}
  const cameras = (
    await navigator.mediaDevices.enumerateDevices().catch(() => [])
  ).filter((device) => device.kind === 'videoinput')
  return {
    stream,
    cameras,
    deviceId: settings.deviceId ?? '',
    mirrored: settings.facingMode !== 'environment',
    muted: stream.getAudioTracks().length === 0,
    shortfall: qualityShortfall(quality, settings),
  }
}

export type CameraRecording = Awaited<ReturnType<typeof startCameraRecording>>

export async function startCameraRecording(
  stream: MediaStream,
  onError: () => void
) {
  const {
    getFirstEncodableAudioCodec,
    getFirstEncodableVideoCodec,
    MediaStreamAudioTrackSource,
    MediaStreamVideoTrackSource,
    Mp4OutputFormat,
    Output,
    QUALITY_HIGH,
    StreamTarget,
  } = await import('mediabunny')
  const videoTrack = stream.getVideoTracks()[0]
  const audioTrack = stream.getAudioTracks()[0]
  if (!videoTrack) throw new Error('The camera has no video track')
  const settings = videoTrack.getSettings()
  const [videoCodec, audioCodec] = await Promise.all([
    getFirstEncodableVideoCodec(['avc', 'vp9', 'av1'], {
      width: settings.width ?? 1280,
      height: settings.height ?? 720,
      bitrate: QUALITY_HIGH,
    }),
    audioTrack
      ? getFirstEncodableAudioCodec(['aac', 'opus'], {
          numberOfChannels: audioTrack.getSettings().channelCount ?? 1,
          sampleRate: audioTrack.getSettings().sampleRate ?? 48_000,
        })
      : null,
  ])
  if (!videoCodec) throw new Error('No video encoder for this camera')

  if (audioTrack && !audioCodec)
    throw new Error('No audio encoder for this microphone')

  void requestPersistence().catch(() => undefined)
  const id = crypto.randomUUID()
  const uri = `media/${id}.mp4`
  const file = await (
    await directory('media')
  ).getFileHandle(`${id}.mp4`, { create: true })
  const output = new Output({
    format: new Mp4OutputFormat({ fastStart: false }),
    target: new StreamTarget(await file.createWritable(), {
      chunked: true,
      chunkSize: CHUNK_BYTES,
    }),
  })
  const video = new MediaStreamVideoTrackSource(videoTrack, {
    codec: videoCodec,
    bitrate: QUALITY_HIGH,
  })
  output.addVideoTrack(video)
  const audio =
    audioTrack && audioCodec
      ? new MediaStreamAudioTrackSource(audioTrack, {
          codec: audioCodec,
          bitrate: QUALITY_HIGH,
        })
      : null
  if (audio) output.addAudioTrack(audio)

  const session = { done: false }
  const discard = async () => {
    session.done = true
    await output.cancel().catch(() => undefined)
    await removeFile(uri).catch(() => undefined)
  }
  await output.start().catch(async (error: unknown) => {
    await discard()
    throw error
  })
  void Promise.race([
    video.errorPromise,
    audio?.errorPromise ?? video.errorPromise,
  ]).catch(() => {
    if (session.done) return
    void discard()
    onError()
  })

  return {
    pause: () => {
      video.pause()
      audio?.pause()
    },
    resume: () => {
      video.resume()
      audio?.resume()
    },
    cancel: discard,
    async stop(): Promise<Asset> {
      session.done = true
      await output.finalize().catch(async (error: unknown) => {
        await removeFile(uri).catch(() => undefined)
        throw error
      })
      const recorded = await readFile(uri)
      const asset = recorded
        ? toAsset(await probeMedia(recorded), id, uri)
        : null
      if (!asset) {
        await removeFile(uri)
        throw new Error('Could not read the camera recording')
      }
      return asset
    },
  }
}
