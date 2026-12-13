import { createEnergyMeter } from '@trimo/core'
import { ALL_FORMATS, BlobSource, Input } from 'mediabunny'
import { readPcmBlocks } from '@/media/pcm-blocks'

export type EnergyRequest = { file: File; fromUs: number; toUs: number }
export type EnergyResponse =
  | { energies: Float32Array; windowUs: number }
  | { silent: true }
  | { failed: true }

self.addEventListener('message', ({ data }: MessageEvent<EnergyRequest>) => {
  void measure(data).then(
    (response) => self.postMessage(response, []),
    () => self.postMessage({ failed: true } satisfies EnergyResponse, [])
  )
})

async function measure(request: EnergyRequest): Promise<EnergyResponse> {
  const input = new Input({
    formats: ALL_FORMATS,
    source: new BlobSource(request.file),
  })
  try {
    const track = await input.getPrimaryAudioTrack()
    if (!track) return { silent: true }
    if (!(await track.canDecode())) throw new Error('No audio decoder')
    const meter = createEnergyMeter({
      sampleRate: track.sampleRate,
      channels: track.numberOfChannels,
    })
    await readPcmBlocks(
      track,
      request.fromUs / 1e6,
      request.toUs / 1e6,
      (block) => meter.add(block)
    )
    const measured = meter.finish()
    return { energies: measured.energies, windowUs: measured.windowUs }
  } finally {
    input.dispose()
  }
}
