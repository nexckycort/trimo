import {
  ALL_FORMATS,
  AudioSampleSink,
  Input,
  UrlSource,
  type AudioSample,
} from 'mediabunny'

const toStereo = (sample: AudioSample) => {
  const left = new Float32Array(sample.numberOfFrames)
  const right = new Float32Array(sample.numberOfFrames)
  sample.copyTo(left, { format: 'f32-planar', planeIndex: 0 })
  sample.copyTo(right, {
    format: 'f32-planar',
    planeIndex: Math.min(1, sample.numberOfChannels - 1),
  })
  return { left, right, timestamp: sample.timestamp, rate: sample.sampleRate }
}

const interpolated = (pcm: Float32Array, index: number) => {
  const first = Math.floor(index)
  const a = pcm[first] ?? 0
  return a + ((pcm[first + 1] ?? a) - a) * (index - first)
}

export async function openPcm(
  uri: string,
  first: number,
  end: number,
  rate: number,
  signal: AbortSignal
) {
  const input = new Input({
    formats: ALL_FORMATS,
    source: new UrlSource(uri, {
      maxCacheSize: 2 * 1024 * 1024,
      getRetryDelay: () => null,
    }),
  })
  const close = () => {
    signal.removeEventListener('abort', close)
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
    const samples = new AudioSampleSink(track).samples(
      Math.max(0, first) / rate,
      end / rate
    )
    let packet: ReturnType<typeof toStereo> | undefined
    let done = false

    return {
      close,
      async read(start: number, left: Float32Array, right: Float32Array) {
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
              time >=
                packet.timestamp + packet.left.length / packet.rate - 1e-10)
          ) {
            // oxlint-disable-next-line eslint/no-await-in-loop -- decoding pulls the next packet in order
            const next = await samples.next()
            if (next.done) {
              done = true
              return
            }
            packet = toStereo(next.value)
            next.value.close()
          }
          if (!packet || time < packet.timestamp - 1e-10) continue
          const index = Math.max(0, (time - packet.timestamp) * packet.rate)
          left[i] = interpolated(packet.left, index)
          right[i] = interpolated(packet.right, index)
        }
      },
    }
  } catch (error) {
    close()
    throw error
  }
}
