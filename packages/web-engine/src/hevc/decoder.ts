import type { EncodedPacket, VideoCodec } from 'mediabunny'
import {
  type DecoderConfig,
  type PackedFrame,
  OutputTimestamps,
  readStreamConfig,
} from './frames.ts'
import decodeWorkerUrl from './hevc.worker.ts?worker&url'
import hevcWasmGlueUrl from './wasm/hevc-decode.js?url'
import hevcWasmBinaryUrl from './wasm/hevc-decode.wasm?url'
import { HevcWorkerClient } from './worker-client.ts'

const DECODABLE_PROFILES = new Set([1, 2])
const PROBE_CODECS: Record<number, string> = {
  1: 'hvc1.1.6.L93.B0',
  2: 'hvc1.2.4.L93.B0',
}

const isHevcCodecString = (codec: string) => /^(?:hev1|hvc1)\./.test(codec)

// The profiles this browser cannot decode itself; the wasm decoder claims
// only those. Empty until registration finishes.
let claimedProfiles = new Set<number>()
let i420p10 = true

const nativelyDecodes = async (codec: string) => {
  if (typeof VideoDecoder === 'undefined') return false
  try {
    return (await VideoDecoder.isConfigSupported({ codec })).supported === true
  } catch {
    return false
  }
}

const supportsI420P10 = () => {
  if (typeof VideoFrame === 'undefined') return true
  try {
    new VideoFrame(new Uint16Array(6), {
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- TS DOM types predate I420P10.
      format: 'I420P10' as VideoPixelFormat,
      codedWidth: 2,
      codedHeight: 2,
      timestamp: 0,
    }).close()
    return true
  } catch {
    return false
  }
}

export type HevcDecoderInstance = {
  init(): Promise<void>
  decode(packet: EncodedPacket): Promise<void>
  flush(): Promise<void>
  discard(): Promise<void>
  close(): void
  onError: (error: Error) => void
}

let decoderClass: (new () => HevcDecoderInstance) | null = null
let decoderSupports:
  | ((codec: string, config: DecoderConfig) => boolean)
  | null = null
let registration: Promise<void> | null = null

// Registers the wasm decoder for the profiles the browser cannot decode
// itself (ADR 13). Mediabunny is imported dynamically so the class lands in
// the same module instance every other main-thread importer sees; a static
// import would bundle a second copy into the entry chunk, and the registry
// the probe reads would stay empty. Cheap and memoized; every context that
// decodes video awaits it before its first decode.
export const registerHevc = (): Promise<void> =>
  (registration ??= (async () => {
    const mediabunny = await import('mediabunny')
    const profiles = new Set(DECODABLE_PROFILES)
    for (const profile of profiles)
      if (await nativelyDecodes(PROBE_CODECS[profile]!))
        profiles.delete(profile)
    if (profiles.size === 0) return
    claimedProfiles = profiles
    i420p10 = supportsI420P10()
    class HevcDecoder extends mediabunny.CustomVideoDecoder {
      static override supports(codec: string, config: DecoderConfig): boolean {
        if (codec !== 'hevc' || claimedProfiles.size === 0) return false
        const stream = readStreamConfig(config.codec, config.description)
        return (
          stream.profileIdc !== null &&
          claimedProfiles.has(stream.profileIdc) &&
          (stream.chromaFormatIdc === null || stream.chromaFormatIdc === 1) &&
          (stream.bitDepthLuma === null || stream.bitDepthLuma <= 10)
        )
      }

      onError: (error: Error) => void = () => {}

      #timestamps = new OutputTimestamps()
      #client: HevcWorkerClient | null = null

      override init() {
        const stream = readStreamConfig(
          this.config.codec,
          this.config.description
        )
        return HevcWorkerClient.open(
          decodeWorkerUrl,
          {
            wasmGlueUrl: hevcWasmGlueUrl,
            wasmBinaryUrl: hevcWasmBinaryUrl,
            nalLengthSize: stream.nalLengthSize,
            parameterSets: stream.parameterSets,
            i420p10,
          },
          ({ frames, suppressed }) => {
            this.#timestamps.noteSuppressed(suppressed)
            for (const frame of frames) this.#emit(frame)
          },
          (error) => this.onError(error)
        ).then((client) => {
          this.#client = client
        })
      }

      override decode(packet: EncodedPacket) {
        this.#timestamps.add({
          timestamp: packet.timestamp,
          duration: packet.duration,
        })
        const client = this.#client
        if (!client) throw new Error('The HEVC decoder is not initialized')
        return client.decode(packet.data)
      }

      override flush() {
        const client = this.#client
        if (!client) return Promise.resolve()
        return client.flush().then((frames) => {
          for (const frame of frames) this.#emit(frame)
          this.#timestamps.reset()
        })
      }

      // Empties the decoder of the seeked-away span without emitting its
      // frames; the next decode feeds a fresh keyframe.
      discard() {
        this.#timestamps.reset()
        return this.#client?.discard() ?? Promise.resolve()
      }

      override close() {
        this.#client?.close()
        this.#client = null
      }

      #emit(frame: PackedFrame) {
        const slot = this.#timestamps.next(frame)
        if (!slot) return
        const videoFrame = new VideoFrame(frame.data, {
          // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- TS DOM types predate I420P10.
          format: frame.format as VideoPixelFormat,
          codedWidth: frame.width,
          codedHeight: frame.height,
          timestamp: Math.round(slot.timestamp * 1_000_000),
          duration: Math.round(slot.duration * 1_000_000),
        })
        this.onSample(new mediabunny.VideoSample(videoFrame))
      }
    }
    mediabunny.registerDecoder(HevcDecoder)
    decoderClass = HevcDecoder
    decoderSupports = (codec, config) => HevcDecoder.supports(codec, config)
  })())

export const hevcDecoderClass = () => decoderClass

export const hevcDecoderSupports = (
  codec: VideoCodec | null,
  config: DecoderConfig
) => {
  if (codec === null || !isHevcCodecString(config.codec)) return false
  return decoderSupports?.(codec, config) === true
}
