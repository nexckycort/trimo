import {
  ALL_FORMATS,
  BlobSource,
  type EncodedPacket,
  EncodedPacketSink,
  Input,
} from 'mediabunny'
import { frameCovers, frameIndexAt } from './scheduling.ts'

const LOOKAHEAD_FRAMES = 5
const DECODE_QUEUE_LIMIT = 8

export class FrameStream {
  private input: Input | undefined
  private readonly wake: () => void
  private readonly onError: (error: unknown) => void
  private readonly decoder: VideoDecoder
  private readonly media: Promise<{
    packets: EncodedPacketSink
    config: VideoDecoderConfig
  }>
  private packets: EncodedPacketSink | undefined
  private generation = 0
  private reading = false
  private ended = false
  private closed = false
  private nextPacket: EncodedPacket | null = null
  private timeUs: number
  private readonly frames: VideoFrame[] = []
  private readonly abort = new AbortController()
  aspect = 1
  rotation = 0

  constructor(
    source: Blob | string,
    timeUs: number,
    wake: () => void,
    onError: (error: unknown) => void
  ) {
    this.timeUs = timeUs
    this.wake = wake
    this.onError = onError
    this.decoder = new VideoDecoder({
      output: (frame) => {
        this.frames.push(frame)
        this.discardEarlierFrames()
        this.wake()
      },
      error: (error) => this.fail(error),
    })
    this.decoder.addEventListener('dequeue', () => this.fill())
    this.media = this.open(source)
    this.seek(timeUs)
  }

  private async open(source: Blob | string) {
    const blob =
      typeof source === 'string' ? await this.fetchBlob(source) : source
    if (this.closed) throw new Error('Video stream closed')
    this.input = new Input({
      formats: ALL_FORMATS,
      source: new BlobSource(blob),
    })
    const track = await this.input.getPrimaryVideoTrack()
    const config = await track?.getDecoderConfig()
    if (!track || !config) throw new Error('No supported video track')
    this.aspect = track.displayWidth / track.displayHeight
    this.rotation = track.rotation
    const packets = new EncodedPacketSink(track)
    return {
      packets,
      config: {
        ...config,
        hardwareAcceleration: 'prefer-hardware',
        optimizeForLatency: true,
      } satisfies VideoDecoderConfig,
    }
  }

  private async fetchBlob(uri: string) {
    const response = await fetch(uri, { signal: this.abort.signal })
    if (!response.ok)
      throw new Error(`Could not open video (HTTP ${response.status})`)
    return response.blob()
  }

  seek(timeUs: number) {
    if (this.covers(timeUs)) return
    const generation = ++this.generation
    this.timeUs = timeUs
    this.decoder.reset()
    this.clearFrames()
    this.reading = false
    this.ended = false
    this.nextPacket = null
    void this.start(timeUs, generation)
  }

  private async start(timeUs: number, generation: number) {
    try {
      const { packets, config } = await this.media
      if (generation !== this.generation) return
      const options = { verifyKeyPackets: true }
      const packet =
        (await packets.getKeyPacket(timeUs / 1_000_000, options)) ??
        (await packets.getFirstKeyPacket(options))
      if (generation !== this.generation) return
      if (!packet) throw new Error('Video track has no keyframe')
      this.packets = packets
      this.nextPacket = packet
      this.decoder.configure(config)
      this.fill()
    } catch (error) {
      if (generation === this.generation) this.fail(error)
    }
  }

  private discardEarlierFrames() {
    const index = frameIndexAt(this.frames, this.timeUs)
    for (let count = 0; count < index; count++) this.frames.shift()!.close()
  }

  frameAt(timeUs: number, precise: boolean) {
    this.timeUs = timeUs
    this.discardEarlierFrames()
    this.fill()
    const frame = this.frames[0]
    if (!frame) return undefined
    return !precise ||
      this.ended ||
      frame.timestamp > timeUs ||
      frameCovers(frame, this.frames[1], timeUs)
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
      this.frames.length > LOOKAHEAD_FRAMES ||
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
        this.frames.length <= LOOKAHEAD_FRAMES &&
        this.decoder.decodeQueueSize < DECODE_QUEUE_LIMIT
      ) {
        this.decoder.decode(packet.toEncodedVideoChunk())
        // oxlint-disable-next-line eslint/no-await-in-loop -- The current demux packet identifies the next one.
        packet = await packets.getNextPacket(packet)
      }
      if (generation !== this.generation) return
      this.nextPacket = packet
      if (!packet) {
        await this.decoder.flush()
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
    this.closed = true
    this.generation++
    this.abort.abort()
    if (this.decoder.state !== 'closed') this.decoder.close()
    this.input?.dispose()
    this.clearFrames()
    this.nextPacket = null
  }
}
