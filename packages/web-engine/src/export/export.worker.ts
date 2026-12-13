import { ENGINE_SCHEMA_VERSION } from '@trimo/core'
import {
  BLOCK_FRAMES,
  createOfflineMix,
  framesAt,
} from '@trimo/web-audio/offline'
import {
  EncodedAudioPacketSource,
  EncodedVideoPacketSource,
  Mp4OutputFormat,
  Output,
  StreamTarget,
  type StreamTargetChunk,
} from 'mediabunny'
import { registerHevc } from '../hevc.ts'
import { compose } from './composition.ts'
import { encoderReady, packetWriter, VideoEncodingError } from './encoders.ts'
import type { ExportEvent, ExportFormat, ExportJob } from './protocol.ts'
import { resolveRange } from './range.ts'
import { exportProgress, frameCount, resolveOptions } from './timing.ts'

declare const self: DedicatedWorkerGlobalScope

const RATE = 48_000
const CHANNELS = 2
const US_PER_SECOND = 1_000_000
const abort = new AbortController()
const send = (event: ExportEvent) => self.postMessage(event, [])

self.addEventListener(
  'message',
  ({ data }: MessageEvent<ExportJob | { type: 'cancel' }>) => {
    if (data.type === 'cancel') {
      abort.abort()
      return
    }
    void run(data).then(
      (result) => send({ type: 'success', ...result }),
      (error: unknown) =>
        send({
          type: 'error',
          message: error instanceof Error ? error.message : String(error),
        })
    )
  }
)

type Settings = ReturnType<typeof resolveOptions>

async function run(
  job: ExportJob
): Promise<{ file: File; format: ExportFormat }> {
  if (!job.platformCodecsOnly) await registerHevc()
  const { timeline } = job
  if (timeline.schemaVersion !== ENGINE_SCHEMA_VERSION)
    throw new Error('Unsupported engine timeline version')
  if (!Number.isSafeInteger(timeline.durationUs) || timeline.durationUs <= 0)
    throw new RangeError('Export requires a non-empty timeline')
  const settings = resolveOptions(job.options)
  if (
    typeof AudioEncoder === 'undefined' ||
    (!settings.audioOnly && typeof VideoEncoder === 'undefined')
  )
    throw new Error('WebCodecs encoding is unavailable')
  const audio = await audioConfig(settings.audioBitrate)
  const root = await navigator.storage.getDirectory()
  const directory = await root.getDirectoryHandle('exports', { create: true })
  const container = settings.audioOnly && audio.codec === 'aac' ? 'm4a' : 'mp4'
  const name = `trimo-export-${job.id}.${container}`
  abort.signal.throwIfAborted()
  const handle = await directory.getFileHandle(name, { create: true })

  try {
    if (settings.audioOnly) {
      await transcode(job, handle, settings, audio)
      return {
        file: await handle.getFile(),
        format: { container, audioCodec: audio.codec },
      }
    }

    for (const hardwareAcceleration of [
      'prefer-hardware',
      'no-preference',
    ] as const) {
      const config = { ...settings.video, hardwareAcceleration }
      // oxlint-disable-next-line eslint/no-await-in-loop -- Try the preferred encoder before falling back.
      const supported = await VideoEncoder.isConfigSupported(config)
      if (!supported.supported) continue
      try {
        // oxlint-disable-next-line eslint/no-await-in-loop -- A replacement encoder starts a fresh file.
        await transcode(job, handle, settings, audio, config)
        return {
          // oxlint-disable-next-line eslint/no-await-in-loop -- Read the file from the first successful encoder.
          file: await handle.getFile(),
          format: {
            container,
            audioCodec: audio.codec,
            videoEncoder: hardwareAcceleration,
          },
        }
      } catch (error) {
        if (
          abort.signal.aborted ||
          hardwareAcceleration === 'no-preference' ||
          !(error instanceof VideoEncodingError)
        )
          throw error
      }
    }
    throw new Error(
      `No supported ${job.options.videoCodec} encoder for the requested export settings`
    )
  } catch (error) {
    await directory.removeEntry(name)
    throw error
  }
}

async function audioConfig(bitrate: number) {
  const config = { sampleRate: RATE, numberOfChannels: CHANNELS, bitrate }
  const aac = { ...config, codec: 'mp4a.40.2' }
  if ((await AudioEncoder.isConfigSupported(aac)).supported)
    return { codec: 'aac' as const, config: aac }
  const opus = { ...config, codec: 'opus' }
  if ((await AudioEncoder.isConfigSupported(opus)).supported)
    return { codec: 'opus' as const, config: opus }
  throw new Error('This browser supports neither AAC nor Opus audio encoding')
}

async function transcode(
  job: ExportJob,
  handle: FileSystemFileHandle,
  settings: Settings,
  audio: Awaited<ReturnType<typeof audioConfig>>,
  config?: VideoEncoderConfig
) {
  const failed = new AbortController()
  const signal = AbortSignal.any([abort.signal, failed.signal])
  signal.throwIfAborted()
  const range = resolveRange(job.timeline.durationUs, job.range)
  const duration = range.endUs - range.startUs
  const firstAudioFrame = framesAt(range.startUs, RATE)
  const samples = Math.max(1, framesAt(duration, RATE))
  const audioEnd = samples / RATE
  const output = new Output({
    format: new Mp4OutputFormat({ fastStart: 'reserve' }),
    target: new StreamTarget(
      new WritableStream({
        write(chunk: StreamTargetChunk) {
          if (
            access.write(chunk.data, { at: chunk.position }) !==
            chunk.data.length
          )
            throw new Error('Could not write export to storage')
        },
      }),
      { chunked: true, chunkSize: 1024 * 1024 }
    ),
  })
  const audioTrack = new EncodedAudioPacketSource(audio.codec)
  output.addAudioTrack(audioTrack, {
    maximumPacketCount:
      Math.ceil(samples / (audio.codec === 'aac' ? BLOCK_FRAMES : 120)) + 2,
  })
  const fail = (error: unknown) => failed.abort(error)
  const sound = packetWriter(fail)
  const audioEncoder = new AudioEncoder({
    output(chunk, metadata) {
      sound.write(chunk, (packet) => {
        const remaining = audioEnd - packet.timestamp
        if (remaining <= 0) return Promise.resolve()
        return audioTrack.add(
          remaining < packet.duration
            ? packet.clone({ duration: remaining })
            : packet,
          metadata
        )
      })
    },
    error: fail,
  })
  const picture = packetWriter(fail)
  const videoTrack = settings.audioOnly
    ? undefined
    : new EncodedVideoPacketSource(settings.codec)
  const videoEncoder =
    videoTrack &&
    new VideoEncoder({
      output: (chunk, metadata) =>
        picture.write(chunk, (packet) => videoTrack.add(packet, metadata)),
      error: (error) => fail(new VideoEncodingError(error.message)),
    })
  const closeEncoders = () => {
    if (audioEncoder.state !== 'closed') audioEncoder.close()
    if (videoEncoder && videoEncoder.state !== 'closed') videoEncoder.close()
  }
  const mix = createOfflineMix(job.timeline, job.sources, RATE, signal)
  const pcm = new Float32Array(CHANNELS * BLOCK_FRAMES)
  let audioFrame = 0
  let lastReported = 0
  const progress = (timeUs: number) => {
    if (timeUs - lastReported < 100_000 || timeUs >= duration) return
    lastReported = timeUs
    send({ type: 'progress', value: exportProgress(timeUs, duration) })
  }

  const audioThrough = async (timeUs: number) => {
    const target = framesAt(timeUs, RATE)
    while (audioFrame < target && audioFrame < samples) {
      const count = Math.min(BLOCK_FRAMES, samples - audioFrame)
      // oxlint-disable-next-line eslint/no-await-in-loop -- Keep audio encoding and muxing bounded by the queue.
      await encoderReady(audioEncoder, signal)
      // oxlint-disable-next-line eslint/no-await-in-loop -- Use the same scratch PCM for each block.
      await mix.read(
        firstAudioFrame + audioFrame,
        pcm.subarray(0, count),
        pcm.subarray(count, 2 * count)
      )
      signal.throwIfAborted()
      const data = new AudioData({
        format: 'f32-planar',
        sampleRate: RATE,
        numberOfFrames: count,
        numberOfChannels: CHANNELS,
        timestamp: Math.round((audioFrame * US_PER_SECOND) / RATE),
        data: pcm.subarray(0, 2 * count),
      })
      try {
        audioEncoder.encode(data)
      } finally {
        data.close()
      }
      audioFrame += count
      // oxlint-disable-next-line eslint/no-await-in-loop -- Bound the packets waiting to be written.
      await sound.ready()
      if (settings.audioOnly)
        progress(Math.round((audioFrame * US_PER_SECOND) / RATE))
    }
  }

  const access = await handle.createSyncAccessHandle()
  signal.addEventListener('abort', closeEncoders, { once: true })
  try {
    access.truncate(0)
    signal.throwIfAborted()
    audioEncoder.configure(audio.config)
    if (videoTrack && videoEncoder && config) {
      output.addVideoTrack(videoTrack, {
        maximumPacketCount: frameCount(duration, config.framerate!),
      })
      try {
        videoEncoder.configure(config)
      } catch (error) {
        if (!(error instanceof DOMException)) throw error
        throw new VideoEncodingError(error.message)
      }
    }
    await output.start()
    if (config && videoEncoder) {
      await compose(
        job.timeline,
        job.sources,
        config,
        signal,
        async (frame, keyFrame) => {
          await encoderReady(videoEncoder, signal)
          try {
            videoEncoder.encode(frame, { keyFrame })
          } catch (error) {
            signal.throwIfAborted()
            if (!(error instanceof DOMException)) throw error
            throw new VideoEncodingError(error.message)
          }
          const endUs = frame.timestamp + (frame.duration ?? 0)
          await audioThrough(endUs)
          await picture.ready()
          progress(endUs)
        },
        range
      )
    }
    await audioThrough(duration)
    signal.throwIfAborted()
    await Promise.all([audioEncoder.flush(), videoEncoder?.flush()])
    await Promise.all([sound.drain(), picture.drain()])
    signal.throwIfAborted()
    await output.finalize()
    access.flush()
    signal.throwIfAborted()
  } catch (error) {
    closeEncoders()
    await Promise.allSettled([sound.drain(), picture.drain()])
    if (output.state === 'started') await output.cancel()
    signal.throwIfAborted()
    throw error
  } finally {
    signal.removeEventListener('abort', closeEncoders)
    closeEncoders()
    mix.close()
    access.close()
  }
}
