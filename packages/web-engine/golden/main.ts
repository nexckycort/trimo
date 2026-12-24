import { createProject, toEngineTimeline } from '@trimo/core'
import { composeFrameAt, uploadPatterns } from '../src/compose/golden/frame.ts'
import { createRenderer } from '../src/renderer.ts'
import { createFontStore } from '../src/text/fonts.ts'
import { GOLDEN_CASES } from './cases.ts'

const CHANNEL_TOLERANCE = 32

const fonts = createFontStore(document.fonts)

const pixelsOf = (source: ImageBitmap) => {
  const canvas = new OffscreenCanvas(source.width, source.height)
  const context = canvas.getContext('2d')!
  context.drawImage(source, 0, 0)
  return {
    canvas,
    data: context.getImageData(0, 0, source.width, source.height).data,
  }
}

const render = async (name: string, golden: string | null) => {
  const spec = GOLDEN_CASES[name]!
  const canvas = new OffscreenCanvas(spec.width, spec.height)
  const renderer = await createRenderer(canvas)
  try {
    const timeline = {
      ...toEngineTimeline({
        ...createProject({ id: 'golden', name: 'Golden', now: 0 }),
        canvas: { ...spec.project, fps: 30 },
        background: { kind: 'color', color: '#30475e' },
      }),
      ...spec.scene,
      texts: spec.texts,
    }
    await fonts.load(timeline)
    renderer.setTextFonts(fonts)
    await renderer.configure(timeline)
    const layers = await uploadPatterns(renderer, timeline)
    renderer.draw(composeFrameAt(timeline, spec.timeUs, layers))
    const missing = renderer.takeMissingFonts()
    const actual = pixelsOf(canvas.transferToImageBitmap())
    const blob = await actual.canvas.convertToBlob({ type: 'image/png' })
    const png = new Uint8Array(await blob.arrayBuffer()).toBase64()
    if (!golden) return { png, missing, differing: null }
    const expected = pixelsOf(
      await createImageBitmap(
        new Blob([Uint8Array.fromBase64(golden)], { type: 'image/png' })
      )
    )
    if (expected.data.length !== actual.data.length)
      return { png, missing, differing: 1 }
    let differing = 0
    for (let index = 0; index < actual.data.length; index += 4) {
      const off =
        Math.abs(actual.data[index]! - expected.data[index]!) >
          CHANNEL_TOLERANCE ||
        Math.abs(actual.data[index + 1]! - expected.data[index + 1]!) >
          CHANNEL_TOLERANCE ||
        Math.abs(actual.data[index + 2]! - expected.data[index + 2]!) >
          CHANNEL_TOLERANCE
      if (off) differing++
    }
    return { png, missing, differing: differing / (actual.data.length / 4) }
  } finally {
    renderer.dispose()
  }
}

declare global {
  interface Window {
    renderTextGolden: typeof render
  }
}

window.renderTextGolden = render
