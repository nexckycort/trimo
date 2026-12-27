import { AUDIO_BITRATE, toEngineTimeline } from '@trimo/core'
import { decodeGif } from '../../export/gif/gif.test-support.ts'
import { exportVideo, releaseExport } from '../../export/index.ts'
import { analyzeMotion } from '../../motion/index.ts'
import { engineText } from '../../text/text.test-support.ts'
import { project } from './scenes.ts'

export const exportStill = async (scenario: 'gif' | 'lut' | 'font') => {
  const timeline = toEngineTimeline(project('a'))
  if (scenario === 'lut')
    timeline.segments[0]!.lut = { uri: 'invalid', intensity: 1 }
  if (scenario === 'font') {
    timeline.fonts = { imported: 'invalid' }
    timeline.texts = [engineText('text', { font: 'imported' })]
  }
  const image = new OffscreenCanvas(32, 32)
  image.getContext('2d')!.fillRect(0, 0, 32, 32)
  const file = await exportVideo(
    timeline,
    { a: await image.convertToBlob(), invalid: new Blob(['invalid']) },
    {
      width: 32,
      height: 32,
      fps: 15,
      videoBitrate: 1_000_000,
      audioBitrate: AUDIO_BITRATE,
      videoCodec: 'h264',
      audioOnly: false,
      gif: true,
    },
    { range: { startUs: 0, endUs: 2_010_000 } }
  )
  try {
    return decodeGif(await file.bytes()).frames.length
  } finally {
    await releaseExport(file)
  }
}

export const cancelMotion = async () => {
  const controller = new AbortController()
  await analyzeMotion({
    key: crypto.randomUUID(),
    source: new Blob(),
    signal: controller.signal,
    onProgress: () =>
      controller.abort(new Error('Stopped at initial progress')),
  })
}
