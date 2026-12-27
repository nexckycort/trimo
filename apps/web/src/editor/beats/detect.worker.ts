import { ALL_FORMATS, BlobSource, Input } from 'mediabunny'
import { forEachPcmBlock } from '@/media/pcm-blocks'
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
    await forEachPcmBlock(
      track,
      request.inUs,
      request.outUs,
      (block, channels, rate, atUs) => detector.add(block, channels, rate, atUs)
    )
    return detector.beatsUs
  } finally {
    input.dispose()
  }
}
