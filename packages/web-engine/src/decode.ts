import {
  ALL_FORMATS,
  BlobSource,
  type EncodedPacket,
  EncodedPacketSink,
  Input,
  UrlSource,
} from 'mediabunny'
import type { KeyedMedia } from './protocol.ts'
import {
  firstFrameIndexFrom,
  frameCovers,
  frameIndexAt,
  keyframeSkipsDecode,
  SEEK_AHEAD_US,
} from './scheduling.ts'
import { TrackDecoder } from './track-decoder.ts'

const LOOKAHEAD_FRAMES = 5
const DECODE_QUEUE_LIMIT = 8
const URL_CACHE_BYTES = 8 * 1024 * 1024
const KEY_PACKET_OPTIONS = { verifyKeyPackets: true }

export class FrameStream {
  readonly source: string
  private readonly input: Input
  private readonly wake: () => void
  private readonly onError: (error: unknown) => void
  private decoder: TrackDecoder | null = null
  private readonly media: Promise<{
    packets: EncodedPacketSink
    config: VideoDecoderConfig
  }>
  private lookahead = LOOKAHEAD_FRAMES
  private packets: EncodedPacketSink | undefined
  private generation = 0
  private reading = false
  private ended = false
  private closed = false
  private nextPacket: EncodedPacket | null = null
  private submittedThroughUs = 0
  private probedAtUs = 0
  private timeUs: number
  seekTargetUs: number
  private readonly frames: VideoFrame[] = []
  aspect = 1
  rotation = 0
  usedAt = 0
  weight = 1

  constructor(
    source: KeyedMedia,
    timeUs: number,
    wake: () => void,
    onError: (error: unknown) => void
  ) {
    this.source = source.key
    this.timeUs = timeUs
    this.seekTargetUs = timeUs
    this.wake = wake
    this.onError = onError
    this.input = new Input({
      formats: ALL_FORMATS,
      source:
        typeof source.media === 'string'
          ? new UrlSource(source.media, {
              maxCacheSize: URL_CACHE_BYTES,
              getRetryDelay: () => null,
            })
          : new BlobSource(source.media),
    })
    this.media = this.open()
    this.seek(timeUs)
  }

  get startUs() {
    return this.frames[0]?.timestamp ?? this.timeUs
  }

  get endUs() {
    return this.frames.at(-1)?.timestamp ?? -1
  }

  get heldFrames() {
    return this.frames.length
  }

  get heldBytes() {
    return this.frames.reduce(
      (total, frame) => total + frame.codedWidth * frame.codedHeight * 1.5,
      0
    )
  }

  private async open() {
    const track = await this.input.getPrimaryVideoTrack()
    const config = await track?.getDecoderConfig()
    if (!track || !config) throw new Error('No supported video track')
    if (track.codec === null) throw new Error('No known video codec')
    if (track.codedWidth * track.codedHeight > 1920 * 1088) {
      this.lookahead = 2
      this.weight = 4
    }
    this.aspect = track.displayWidth / track.displayHeight
    this.rotation = track.rotation
    this.decoder = new TrackDecoder(track.codec, {
      onFrame: (frame) => {
        const next = this.frames.findIndex(
          (queued) => queued.timestamp > frame.timestamp
        )
        if (next === -1) this.frames.push(frame)
        else this.frames.splice(next, 0, frame)
        this.discardEarlierFrames()
        this.wake()
      },
      onError: (error) => this.fail(error),
      onWake: () => this.fill(),
    })
    const hardware: VideoDecoderConfig = {
      ...config,
      hardwareAcceleration: 'prefer-hardware',
      optimizeForLatency: true,
    }
    const supported = await VideoDecoder.isConfigSupported(hardware)
    return {
      packets: new EncodedPacketSink(track),
      config: supported.supported
        ? hardware
        : { ...hardware, hardwareAcceleration: 'no-preference' as const },
    }
  }

  seek(timeUs: number, following = false) {
    if (this.closed || this.covers(timeUs)) return
    if (
      following &&
      this.packets &&
      this.nextPacket &&
      timeUs >= this.startUs
    ) {
      if (timeUs - this.probedAtUs < SEEK_AHEAD_US) return
      this.probedAtUs = timeUs
      void this.skipAhead(this.packets, timeUs, this.generation)
      return
    }
    this.restart(timeUs)
  }

  private async skipAhead(
    packets: EncodedPacketSink,
    timeUs: number,
    generation: number
  ) {
    const key = await packets
      .getKeyPacket(timeUs / 1_000_000, KEY_PACKET_OPTIONS)
      .catch(() => null)
    if (
      key &&
      generation === this.generation &&
      keyframeSkipsDecode(
        key.microsecondTimestamp,
        this.submittedThroughUs,
        this.timeUs
      ) &&
      !this.covers(this.timeUs)
    )
      this.restart(this.timeUs, key)
  }

  private restart(timeUs: number, key?: EncodedPacket) {
    const generation = ++this.generation
    this.timeUs = timeUs
    this.seekTargetUs = timeUs
    this.probedAtUs = timeUs
    if (
      this.decoder?.state === 'configured' ||
      this.decoder?.state === 'configuring'
    )
      this.decoder.reset()
    this.clearFrames()
    this.reading = false
    this.ended = false
    this.nextPacket = null
    void this.start(timeUs, generation, key)
  }

  private async start(timeUs: number, generation: number, key?: EncodedPacket) {
    try {
      const { packets, config } = await this.media
      if (generation !== this.generation) return
      const packet =
        key ??
        (await packets.getKeyPacket(timeUs / 1_000_000, KEY_PACKET_OPTIONS)) ??
        (await packets.getFirstKeyPacket(KEY_PACKET_OPTIONS))
      if (generation !== this.generation) return
      if (!packet) throw new Error('Video track has no keyframe')
      this.submittedThroughUs = packet.microsecondTimestamp
      this.packets = packets
      this.nextPacket = packet
      const decoder = this.decoder
      if (!decoder) throw new Error('The track decoder is missing')
      await decoder.configure(config)
      this.fill()
    } catch (error) {
      if (generation === this.generation) this.fail(error)
    }
  }

  private discardEarlierFrames() {
    const index = frameIndexAt(this.frames, this.timeUs)
    for (let count = 0; count < index; count++) this.frames.shift()!.close()
  }

  frameAt(timeUs: number, precise: boolean, inUs = Number.NEGATIVE_INFINITY) {
    this.timeUs = timeUs
    this.discardEarlierFrames()
    this.fill()
    const index = firstFrameIndexFrom(this.frames, inUs)
    const frame = this.frames[index]
    if (!frame) return undefined
    return !precise ||
      this.ended ||
      frame.timestamp > timeUs ||
      frameCovers(frame, this.frames[index + 1], timeUs)
      ? frame
      : undefined
  }

  private covers(timeUs: number) {
    const first = this.frames[0]
    const last = this.frames.at(-1)
    return (
      first &&
      last &&
      timeUs >= first.timestamp &&
      (this.ended || frameCovers(last, undefined, timeUs))
    )
  }

  private fill() {
    if (
      this.reading ||
      !this.nextPacket ||
      !this.packets ||
      !this.decoder ||
      this.frames.length > this.lookahead ||
      this.decoder.decodeQueueSize >= DECODE_QUEUE_LIMIT
    )
      return
    this.reading = true
    void this.decode(this.packets, this.nextPacket, this.generation)
  }

  private async decode(
    packets: EncodedPacketSink,
    packet: EncodedPacket | null,
    generation: number
  ) {
    try {
      while (
        generation === this.generation &&
        packet &&
        this.decoder &&
        this.frames.length <= this.lookahead &&
        this.decoder.decodeQueueSize < DECODE_QUEUE_LIMIT
      ) {
        this.decoder.decode(packet)
        this.submittedThroughUs = Math.max(
          this.submittedThroughUs,
          packet.microsecondTimestamp
        )
        // oxlint-disable-next-line eslint/no-await-in-loop -- The current demux packet identifies the next one.
        packet = await packets.getNextPacket(packet)
      }
      if (generation !== this.generation) return
      this.nextPacket = packet
      if (!packet) {
        await this.decoder?.flush()
        if (generation !== this.generation) return
        this.ended = true
        this.wake()
      }
    } catch (error) {
      if (generation === this.generation) this.fail(error)
    } finally {
      if (generation === this.generation) this.reading = false
    }
  }

  private fail(error: unknown) {
    if (this.closed) return
    this.close()
    this.onError(error)
  }

  private clearFrames() {
    this.frames.forEach((frame) => frame.close())
    this.frames.length = 0
  }

  close() {
    if (this.closed) return
    this.closed = true
    this.generation++
    if (this.decoder && this.decoder.state !== 'closed') this.decoder.close()
    this.input.dispose()
    this.clearFrames()
    this.nextPacket = null
  }
}
