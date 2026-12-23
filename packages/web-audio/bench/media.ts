import { createProject, insertClips, toEngineTimeline } from '@trimo/core'
import {
  AudioSample,
  AudioSampleSource,
  BufferTarget,
  Output,
  WebMOutputFormat,
} from 'mediabunny'

export const RATE = 48_000

export async function makeTone() {
  const rate = 44_100
  const output = new Output({
    format: new WebMOutputFormat(),
    target: new BufferTarget(),
  })
  const source = new AudioSampleSource({ codec: 'opus', bitrate: 96_000 })
  output.addAudioTrack(source)
  await output.start()
  const data = new Float32Array(rate * 2)
  for (let i = 0; i < rate; i++) {
    data[i * 2] = Math.sin((i * 440 * 2 * Math.PI) / rate) / 4
    data[i * 2 + 1] = Math.sin((i * 330 * 2 * Math.PI) / rate) / 4
  }
  for (let second = 0; second < 34; second++) {
    const sample = new AudioSample({
      data,
      sampleRate: rate,
      numberOfChannels: 2,
      format: 'f32',
      timestamp: second,
    })
    // oxlint-disable-next-line eslint/no-await-in-loop -- the encoder applies backpressure in timestamp order
    await source.add(sample)
    sample.close()
  }
  await output.finalize()
  return URL.createObjectURL(
    new Blob([output.target.buffer ?? new ArrayBuffer(0)], {
      type: 'audio/webm',
    })
  )
}

export function benchTimeline(
  uri: string,
  sources: number,
  seconds: number,
  speed = 1
) {
  const durationUs = seconds * 1_000_000
  const base = createProject({ id: 'bench', name: 'Audio benchmark', now: 0 })
  const project = insertClips(
    base,
    [
      {
        clipId: 'duration',
        asset: {
          id: 'gap',
          uri: 'blank',
          kind: 'image',
          durationUs: 0,
          width: 16,
          height: 16,
        },
      },
    ],
    0
  )
  const timeline = toEngineTimeline({
    ...project,
    clips: project.clips.map((clip) => ({
      ...clip,
      outUs: durationUs * speed,
      speed,
      volume: 0.2,
    })),
  })
  if (speed !== 1) {
    const main = timeline.segments[0]
    if (main) timeline.segments[0] = { ...main, uri, kind: 'video' }
    return timeline
  }
  return {
    ...timeline,
    audio: Array.from({ length: sources }, (_, i) => ({
      id: `voice-${i}`,
      uri,
      startUs: 0,
      inUs: 0,
      outUs: durationUs,
      sourceDurationUs: 34_000_000,
      volume: 0.2,
      fadeInUs: 100_000,
      fadeOutUs: 100_000,
      speed: 1,
      noiseReduction: 0,
      enhanceVoice: false,
      duck: null,
    })),
  }
}
