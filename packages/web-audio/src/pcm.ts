import {
  ALL_FORMATS,
  AudioSampleSink,
  BlobSource,
  Input,
  UrlSource,
  type AudioSample,
} from 'mediabunny'

export type StereoPacket = {
  left: Float32Array
  right: Float32Array
  timestamp: number
  rate: number
}

const toStereo = (sample: AudioSample): StereoPacket => {
  const left = new Float32Array(sample.numberOfFrames)
  const right = new Float32Array(sample.numberOfFrames)
  sample.copyTo(left, { format: 'f32-planar', planeIndex: 0 })
  sample.copyTo(right, {
    format: 'f32-planar',
    planeIndex: Math.min(1, sample.numberOfChannels - 1),
  })
  return { left, right, timestamp: sample.timestamp, rate: sample.sampleRate }
}

async function* stereo(samples: AsyncGenerator<AudioSample>) {
  for await (const sample of samples) {
    const packet = toStereo(sample)
    sample.close()
    yield packet
  }
}

export async function openPcm(
  source: Blob | string,
  first: number,
  end: number,
  rate: number,
  signal: AbortSignal
) {
  const input = new Input({
    formats: ALL_FORMATS,
    source:
      typeof source === 'string'
        ? new UrlSource(source, {
            maxCacheSize: 2 * 1024 * 1024,
            getRetryDelay: () => null,
          })
        : new BlobSource(source),
  })
  let samples: AsyncGenerator<AudioSample> | undefined
  const close = () => {
    signal.removeEventListener('abort', close)
    if (samples) void samples.return(undefined).catch(() => {})
    samples = undefined
    input.dispose()
  }
  signal.throwIfAborted()
  signal.addEventListener('abort', close, { once: true })
  try {
    const track = await input.getPrimaryAudioTrack()
    if (!track) {
      close()
      return null
    }
    if (!(await track.canDecode())) throw new Error('Unsupported audio codec')
    signal.throwIfAborted()
    samples = new AudioSampleSink(track).samples(
      Math.max(0, first) / rate,
      end / rate
    )
    return { close, read: pcmReader(stereo(samples), first, end, rate) }
  } catch (error) {
    close()
    throw error
  }
}

export function pcmReader(
  packets: AsyncIterator<StereoPacket>,
  first: number,
  end: number,
  rate: number
) {
  let packet: StereoPacket | undefined
  let tailLeft = 0
  let tailRight = 0
  let done = false

  return async (start: number, left: Float32Array, right: Float32Array) => {
    left.fill(0)
    right.fill(0)
    for (
      let i = Math.max(0, first - start);
      i < Math.min(left.length, end - start);
      i++
    ) {
      const time = (start + i) / rate
      while (
        !done &&
        (!packet ||
          time >
            packet.timestamp + (packet.left.length - 1) / packet.rate + 1e-10)
      ) {
        // oxlint-disable-next-line eslint/no-await-in-loop -- decoding pulls the next packet in order
        const next = await packets.next()
        if (next.done) {
          done = true
          return
        }
        tailLeft = packet?.left.at(-1) ?? 0
        tailRight = packet?.right.at(-1) ?? 0
        packet = next.value
      }
      if (!packet) continue
      const index = (time - packet.timestamp) * packet.rate
      if (index < -1) continue
      left[i] = interpolated(packet.left, index, tailLeft)
      right[i] = interpolated(packet.right, index, tailRight)
    }
  }
}

const interpolated = (pcm: Float32Array, index: number, tail: number) => {
  if (index < 0) return tail + ((pcm[0] ?? tail) - tail) * (index + 1)
  const first = Math.floor(index)
  const a = pcm[first] ?? 0
  return a + ((pcm[first + 1] ?? a) - a) * (index - first)
}
