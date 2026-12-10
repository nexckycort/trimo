import type { EncodedPacket, VideoCodec } from 'mediabunny'
import { hevcDecoderClass, hevcDecoderSupports, registerHevc } from './hevc.ts'

export type DecoderSink = {
  onFrame: (frame: VideoFrame) => void
  onError: (error: unknown) => void
  onWake: () => void
}

type HevcDecoderInstance = InstanceType<
  NonNullable<ReturnType<typeof hevcDecoderClass>>
>

type CustomDecoder = {
  decoder: HevcDecoderInstance
  ready: Promise<void>
  pending: EncodedPacket[]
  queue: number
  closed: boolean
}

const isHevcCodec = (codec: string) => /^(?:hev1|hvc1)\./.test(codec)

// Decodes the packets of one track, through WebCodecs when the browser
// supports the codec and through the registered wasm decoder when it does not
// (ADR 13). The surface mirrors the parts of VideoDecoder the packet pumps
// use, with packets instead of chunks. Like Mediabunny's own sinks, the wasm
// decoder is never reset: seeks feed it again from a keyframe, and a seek
// away flushes what it held without emitting it.
export class TrackDecoder {
  state: 'unconfigured' | 'configuring' | 'configured' | 'closed' =
    'unconfigured'
  #native: VideoDecoder | null = null
  #custom: CustomDecoder | null = null
  #listeners: (() => void)[] = []
  #drainWaiters: { limit: number; resolve: () => void }[] = []

  #codec: VideoCodec
  #sink: DecoderSink

  constructor(codec: VideoCodec, sink: DecoderSink) {
    this.#codec = codec
    this.#sink = sink
  }

  get decodeQueueSize() {
    return this.#custom
      ? this.#custom.queue
      : (this.#native?.decodeQueueSize ?? 0)
  }

  addEventListener(type: 'dequeue', listener: () => void) {
    if (type !== 'dequeue') return
    this.#listeners.push(listener)
    this.#native?.addEventListener('dequeue', () => {
      listener()
      this.#drained()
    })
  }

  // Resolves once the decode queue has room for another packet; pump loops
  // wait on this instead of a wake event that can be missed.
  waitForQueue(limit: number): Promise<void> {
    if (this.decodeQueueSize < limit) return Promise.resolve()
    return new Promise<void>((resolve) => {
      this.#drainWaiters.push({ limit, resolve })
    })
  }

  async configure(config: VideoDecoderConfig) {
    if (this.state === 'closed') return
    if (isHevcCodec(config.codec)) await registerHevc()
    if (hevcDecoderSupports(this.#codec, config)) {
      // Seeks feed the same wasm decoder again from a keyframe, so a live one
      // stays warm instead of paying its worker boot on every reconfiguration.
      this.#custom?.pending.splice(0)
      if (this.#custom) {
        this.state = 'configured'
        return
      }
      this.#configureCustom(config)
      return
    }
    this.#disposeCustom()
    this.#native ??= new VideoDecoder({
      output: this.#sink.onFrame,
      error: this.#sink.onError,
    })
    this.#native.addEventListener('dequeue', () => {
      this.#listeners.forEach((listener) => listener())
      this.#drained()
    })
    if (this.#native.state === 'configured') this.#native.reset()
    this.#native.configure(config)
    this.state = 'configured'
  }

  decode(packet: EncodedPacket) {
    if (this.state === 'closed' || !this.#custom) {
      this.#native?.decode(packet.toEncodedVideoChunk())
      return
    }
    void this.#feedCustom(this.#custom, packet)
  }

  async flush() {
    const custom = this.#custom
    if (!custom) {
      await this.#native?.flush().catch(() => undefined)
      return
    }
    await custom.ready
    if (custom.closed || this.#custom !== custom) return
    // The remaining frames reach the sink during the custom decoder's flush.
    await custom.decoder.flush()
  }

  reset() {
    if (this.state === 'closed') return
    const custom = this.#custom
    if (!custom) {
      this.#native?.reset()
      this.state = 'unconfigured'
      return
    }
    // The seeked-away span flushes without emitting, so its pending slots
    // cannot leak into the next seek's timestamps.
    custom.pending.splice(0)
    void custom.ready.then(() => {
      if (custom.closed || this.#custom !== custom) return
      void custom.decoder.discard()
    })
  }

  close() {
    if (this.state === 'closed') return
    if (this.#native && this.#native.state !== 'closed') this.#native.close()
    this.#disposeCustom()
    this.#listeners.length = 0
    this.#native = null
    this.state = 'closed'
  }

  #configureCustom(config: VideoDecoderConfig) {
    const Coder = hevcDecoderClass()
    if (!Coder) throw new Error('The HEVC wasm decoder did not register')
    this.#disposeCustom()
    this.#native = null
    this.state = 'configuring'
    const decoder = new Coder()
    const custom: CustomDecoder = {
      decoder,
      ready: Promise.resolve(),
      pending: [],
      queue: 0,
      closed: false,
    }
    this.#custom = custom
    Object.assign(decoder, {
      codec: this.#codec,
      config,
      onSample: (sample: { toVideoFrame(): VideoFrame }) =>
        this.#sink.onFrame(sample.toVideoFrame()),
    })
    // Packets fed while the wasm decoder boots (a worker opens it) queue up
    // and feed in order once init resolves.
    custom.ready = Promise.resolve(decoder.init()).then(
      () => {
        if (custom.closed) return undefined
        return Promise.all(
          custom.pending
            .splice(0)
            .map((packet) => this.#feedCustom(custom, packet))
        ).then(() => undefined)
      },
      (error: unknown) => {
        if (this.#custom === custom) {
          this.#custom = null
          this.state = 'unconfigured'
        }
        this.#sink.onError(error)
      }
    )
  }

  #feedCustom(custom: CustomDecoder, packet: EncodedPacket) {
    if (custom.closed) return Promise.resolve()
    custom.queue++
    const done = () => {
      custom.queue--
      if (custom.queue <= 0) this.#listeners.forEach((listener) => listener())
      this.#drained()
    }
    return custom.ready
      .then(() => {
        if (custom.closed) return undefined
        return custom.decoder.decode(packet)
      })
      .then(done, (error: unknown) => {
        done()
        if (!custom.closed && this.#custom === custom) {
          this.#sink.onError(error)
        }
      })
  }

  #drained() {
    this.#drainWaiters = this.#drainWaiters.filter((waiter) => {
      if (this.decodeQueueSize >= waiter.limit) return true
      waiter.resolve()
      return false
    })
  }

  #disposeCustom() {
    const custom = this.#custom
    if (!custom) return
    this.#custom = null
    custom.closed = true
    void custom.ready.then(
      () => custom.decoder.close(),
      () => undefined
    )
  }
}
