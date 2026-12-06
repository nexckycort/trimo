import { ALL_FORMATS, AudioSampleSink, BlobSource, Input } from 'mediabunny'
import { createOnsetDetector } from './onset'

export type BeatRequest = { file: File; inUs: number; outUs: number }
export type BeatResponse = { beatsUs: number[] } | { failed: true }

self.addEventListener('message', ({ data }: MessageEvent<BeatRequest>) => {
  void detect(data).then(
    (beatsUs) => self.postMessage({ beatsUs } satisfies BeatResponse, []),
    () => self.postMessage({ failed: true } satisfies BeatResponse, [])
  )
})

async function detect(request: BeatRequest) {
  const input = new Input({
    formats: ALL_FORMATS,
    source: new BlobSource(request.file),
  })
  try {
    const track = await input.getPrimaryAudioTrack()
    if (!track) throw new Error('Missing audio track')
    const detector = createOnsetDetector()
    let pcm = new Float32Array(0)
    for await (const sample of new AudioSampleSink(track).samples(
      request.inUs / 1e6,
      request.outUs / 1e6
    )) {
      using audio = sample
      const sampleUs = audio.microsecondTimestamp
      const first = Math.max(
        0,
        Math.ceil(((request.inUs - sampleUs) * audio.sampleRate) / 1e6)
      )
      const end = Math.min(
        audio.numberOfFrames,
        Math.ceil(((request.outUs - sampleUs) * audio.sampleRate) / 1e6)
      )
      if (first >= end) continue
      const count = (end - first) * audio.numberOfChannels
      if (pcm.length < count) pcm = new Float32Array(count)
      const block = pcm.subarray(0, count)
      audio.copyTo(block, {
        format: 'f32',
        planeIndex: 0,
        frameOffset: first,
        frameCount: end - first,
      })
      detector.add(
        block,
        audio.numberOfChannels,
        audio.sampleRate,
        sampleUs + (first * 1e6) / audio.sampleRate
      )
    }
    return detector.beatsUs
  } finally {
    input.dispose()
  }
}
