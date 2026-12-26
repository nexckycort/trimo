import {
  createProject,
  DEFAULT_TRANSFORM,
  engineMask,
  insertClips,
  NEUTRAL_ADJUSTMENTS,
  toEngineTimeline,
  type EngineFilterSegment,
  type EngineOverlay,
  type EngineSegment,
  type Mask,
} from '@trimo/core'
import { createComposeFrame, overlaySlot } from '../compose/layers.ts'
import { compose } from '../export/composition.ts'
import { createRenderer, type Layer } from '../renderer.ts'

const SIDE = 16
const INPUT = [112, 168, 80]
const BACKGROUND = [16, 24, 48]
const squareMask = (mask: Mask) =>
  engineMask(mask, { width: SIDE, height: SIDE })
const LUT = 'luts/swap.cube'

export const SWAP_CUBE = new Blob([
  'LUT_3D_SIZE 2\n0 0 0\n0 0 1\n0 1 0\n0 1 1\n1 0 0\n1 0 1\n1 1 0\n1 1 1\n',
])

export const lookTimeline = (width: number, height: number) => ({
  ...toEngineTimeline(
    insertClips(
      createProject({ id: 'golden', name: 'Golden', now: 0 }),
      [
        {
          clipId: 'clip',
          asset: {
            id: 'image',
            uri: 'source.png',
            kind: 'image',
            durationUs: 1_000_000,
            width,
            height,
          },
        },
      ],
      0
    )
  ),
  canvas: { width, height, fps: 30 },
  background: { kind: 'color' as const, color: '#101830' },
})

const configure = async (
  renderer: Awaited<ReturnType<typeof createRenderer>>,
  filters: EngineFilterSegment[]
) => {
  const timeline = lookTimeline(SIDE, SIDE)
  const item = { ...timeline.segments[0]!, lut: { uri: LUT, intensity: 0.75 } }
  await renderer.configure(
    { ...timeline, segments: [item], filters },
    (uri) => ({
      key: uri,
      media: SWAP_CUBE,
    })
  )
  return timeline.segments[0]!
}

export const compareLookGoldens = async () => {
  const canvas = new OffscreenCanvas(SIDE, SIDE)
  const readback = new OffscreenCanvas(SIDE, SIDE).getContext('2d', {
    willReadFrequently: true,
  })!
  const renderer = await createRenderer(canvas)
  const composition = createComposeFrame()
  const render = (
    picture: Layer,
    item: EngineSegment | EngineOverlay,
    timeUs = 0
  ) => {
    composition.timeUs = timeUs
    if ('chroma' in item) {
      composition.mainCount = 0
      composition.overlayCount = 1
      const slot = overlaySlot(composition, 0)
      slot.picture = picture
      slot.overlay = item
    } else {
      composition.mainCount = 1
      composition.overlayCount = 0
      composition.main[0]!.picture = picture
      composition.main[0]!.segment = item
    }
    renderer.draw(composition)
  }
  const drawLook = (layer: Layer, item: EngineSegment | EngineOverlay) => {
    renderer.prepareLook(item)
    render(layer, item)
  }
  const image = new ImageData(SIDE, SIDE)
  const keyed = new ImageData(SIDE, SIDE)
  for (let pixel = 0; pixel < SIDE * SIDE; pixel++) {
    image.data.set([...INPUT, 255], pixel * 4)
    keyed.data.set(
      pixel % SIDE < SIDE / 2 ? [0, 255, 0, 255] : [224, 64, 32, 255],
      pixel * 4
    )
  }
  const wrong: string[] = []
  const check = (
    name: string,
    expected: (x: number, y: number) => number[] | undefined,
    output: CanvasImageSource = canvas,
    tolerance = 2
  ) => {
    readback.drawImage(output, 0, 0)
    const data = readback.getImageData(0, 0, SIDE, SIDE).data
    for (let y = 0; y < SIDE; y++) {
      for (let x = 0; x < SIDE; x++) {
        const offset = (y * SIDE + x) * 4
        const pixel = Array.from(data.subarray(offset, offset + 4))
        const rgb = expected(x, y)
        if (!rgb) continue
        const golden = [...rgb, 255]
        if (
          pixel.some(
            (channel, index) => Math.abs(channel - golden[index]!) > tolerance
          )
        ) {
          wrong.push(
            `${name} (${x}, ${y}): ${pixel.join(',')} instead of ${golden.join(',')}`
          )
          return
        }
      }
    }
  }
  const bitmap = await createImageBitmap(image)
  const keyedBitmap = await createImageBitmap(keyed)
  try {
    const clip = await configure(renderer, [
      { id: 'a', kind: 'warm', intensity: 1, startUs: 1, endUs: 3 },
      { id: 'b', kind: 'mono', intensity: 1, startUs: 2, endUs: 4 },
    ])
    const input = renderer.upload(bitmap)
    const keyedInput = renderer.upload(keyedBitmap)
    render(input, clip, 0)
    check('ungraded', () => INPUT)
    render(input, clip, 2)
    check('in-range overlapping filters', () => [151, 151, 151])
    render(input, clip, 4)
    check('end-exclusive lane', () => INPUT)

    const presets = [
      { kind: 'mono', golden: [150, 150, 150] },
      { kind: 'sepia', golden: [188, 168, 130] },
      { kind: 'vivid', golden: [93, 181, 43] },
      { kind: 'warm', golden: [121, 168, 69] },
      { kind: 'cool', golden: [99, 168, 88] },
      { kind: 'fade', golden: [125, 154, 108] },
      { kind: 'goldenNight', golden: [109, 173, 38] },
      { kind: 'highSaturation', golden: [89, 185, 26] },
      { kind: 'tealOrange', golden: [105, 175, 74] },
      { kind: 'lasVegas', golden: [115, 193, 46] },
      { kind: 'orangeGreen', golden: [108, 184, 63] },
      { kind: 'goodNight', golden: [76, 144, 64] },
    ] as const
    presets.forEach((preset) => {
      drawLook(input, {
        ...clip,
        filter: { kind: preset.kind, intensity: 1 },
      })
      check(preset.kind, () => [...preset.golden])
    })
    const frame = new VideoFrame(bitmap, { timestamp: 0 })
    try {
      drawLook(
        { kind: 'video', frame, aspect: 1, rotation: 0 },
        {
          ...clip,
          filter: { kind: 'warm', intensity: 0.5 },
          lut: { uri: LUT, intensity: 0.75 },
          adjust: { ...NEUTRAL_ADJUSTMENTS, brightness: 0.2, contrast: 0.5 },
        }
      )
      check('video with clip filter, two adjustments and LUT', () => [
        88, 194, 115,
      ])
    } finally {
      frame.close()
    }
    const overlay: EngineOverlay = {
      id: 'overlay',
      uri: clip.uri,
      startUs: 0,
      inUs: clip.inUs,
      outUs: clip.outUs,
      sourceDurationUs: clip.sourceDurationUs,
      volume: clip.volume,
      keyframes: [],
      kind: 'image',
      transform: { ...DEFAULT_TRANSFORM, scale: 1 },
      blend: 'normal',
      cutout: null,
      run: null,
      width: SIDE,
      height: SIDE,
      adjust: NEUTRAL_ADJUSTMENTS,
      chroma: {
        color: '#00ff00',
        similarity: 0.2,
        smoothness: 0.08,
        spill: 0.1,
      },
      mask: squareMask({ shape: 'circle', feather: 0.5, invert: true }),
    }
    drawLook(keyedInput, overlay)
    check('inverted feathered circle over chroma', (x, y) => {
      if (x < SIDE / 2) return BACKGROUND
      const radius = Math.hypot(x - 7.5, y - 7.5)
      const t = Math.min(1, Math.max(0, (radius - 6) / 4))
      const alpha = t * t * (3 - 2 * t)
      return [16 + 208 * alpha, 24 + 40 * alpha, 48 - 16 * alpha]
    })
    const shapes = ['rect', 'heart', 'star'] as const
    shapes.forEach((shape) => {
      drawLook(input, {
        ...overlay,
        chroma: null,
        mask: squareMask({ shape, feather: 0, invert: false }),
      })
      check(shape, (x, y) => {
        if (x === 8 && y === 8) return INPUT
        if (x === 0 && y === 0) return BACKGROUND
        if (x === 12 && y === 3) return shape === 'star' ? BACKGROUND : INPUT
        if (x === 12 && y === 12 && shape === 'heart') return BACKGROUND
        return undefined
      })
    })
    drawLook(input, {
      ...clip,
      mask: squareMask({ shape: 'linear', feather: 0, invert: false }),
    })
    check('a linear mask shows the background under a clip', (_, y) =>
      y < 7 ? INPUT : y > 8 ? BACKGROUND : undefined
    )
    drawLook(input, {
      ...clip,
      mask: squareMask({ shape: 'linear', feather: 1, invert: false }),
    })
    check('a full feather dissolves half the frame', (_, y) => {
      const t = Math.min(1, Math.max(0, (y + 0.5 - 4) / 8))
      const kept = 1 - t * t * (3 - 2 * t)
      return INPUT.map(
        (channel, index) =>
          BACKGROUND[index]! + (channel - BACKGROUND[index]!) * kept
      )
    })
    const mirrored = { crop: clip.crop, flipX: true, flipY: false }
    drawLook(input, {
      ...clip,
      ...mirrored,
      transform: { ...clip.transform, scale: 0.5 },
      mask: engineMask(
        { shape: 'linear', feather: 0, invert: false, x: 0.25, rotation: 90 },
        { width: SIDE, height: SIDE },
        mirrored
      ),
    })
    check('a mask follows the scale of a flipped clip', (x, y) => {
      if (y < 4 || y > 11 || x < 5 || x > 11) return BACKGROUND
      return x > 6 ? INPUT : undefined
    })
    for (const vignette of [-0.5, 0.5]) {
      drawLook(input, {
        ...clip,
        adjust: { ...NEUTRAL_ADJUSTMENTS, vignette },
      })
      check(`vignette ${vignette}`, (x, y) => {
        const radius = Math.hypot(x - 7.5, y - 7.5) / Math.hypot(8, 8)
        const strength = Math.max(0, (radius - 0.4) / 0.6) * 0.5
        return INPUT.map(
          (channel) => channel + ((vignette > 0 ? 0 : 255) - channel) * strength
        )
      })
    }

    const source = new OffscreenCanvas(SIDE, SIDE)
    source.getContext('2d')!.putImageData(image, 0, 0)
    const timeline = lookTimeline(SIDE, SIDE)
    const clamped = {
      ...clip,
      filter: { kind: 'sepia' as const, intensity: 1 },
      adjust: { ...NEUTRAL_ADJUSTMENTS, contrast: -1, vignette: 0.5 },
    }
    const white = new ImageData(SIDE, SIDE)
    white.data.fill(255)
    const whiteBitmap = await createImageBitmap(white)
    const whiteLayer = renderer.upload(whiteBitmap)
    whiteBitmap.close()
    try {
      drawLook(whiteLayer, clamped)
      check('preset clips before the look adjustment', (x, y) =>
        x === 8 && y === 8 ? [191, 191, 183] : undefined
      )
    } finally {
      whiteLayer.texture.destroy()
    }

    const segment = {
      ...timeline.segments[0]!,
      outUs: 1_000_000,
      lut: { uri: LUT, intensity: 1 },
    }
    const pending = {
      ...segment,
      filter: { kind: 'warm' as const, intensity: 0.5 },
    }
    const cubeText = Promise.withResolvers<string>()
    const delayed = Object.assign(new Blob(), { text: () => cubeText.promise })
    const resolveDelayed = (uri: string) => ({
      key: `delayed:${uri}`,
      media: delayed,
    })
    const before = renderer.configure(
      { ...timeline, segments: [pending] },
      resolveDelayed,
      () => wrong.push('a superseded timeline received a LUT update')
    )
    const current = { ...pending }
    let wakes = 0
    const after = renderer.configure(
      { ...timeline, segments: [current] },
      resolveDelayed,
      () => wakes++
    )
    render(input, current)
    check('a pending LUT preserves the clip filter', () => [116, 168, 74])
    cubeText.resolve(await SWAP_CUBE.text())
    await Promise.all([before, after])
    if (wakes !== 1) wrong.push(`expected one LUT wake, got ${wakes}`)
    render(input, current)
    check('the current timeline receives the loaded LUT', () => [74, 168, 116])
    await renderer.configure({ ...timeline, segments: [current] }, () => ({
      key: 'invalid',
      media: new Blob(['invalid cube']),
    }))
    render(input, current)
    check('an unreadable replacement evicts the previous LUT', () => [
      116, 168, 74,
    ])

    const exportTimeline = {
      ...timeline,
      durationUs: 1_000_000,
      segments: [segment],
      filters: [
        {
          id: 'export',
          kind: 'warm' as const,
          intensity: 1,
          startUs: 0,
          endUs: 500_000,
        },
      ],
    }
    await renderer.configure(exportTimeline, (uri) => ({
      key: uri,
      media: SWAP_CUBE,
    }))
    render(input, segment, 0)
    check('preview applies LUT before the filter lane', () => [86, 168, 96])
    const timestamps: number[] = []
    await compose(
      exportTimeline,
      { [segment.uri]: await source.convertToBlob(), [LUT]: SWAP_CUBE },
      { codec: 'avc1.42001e', width: SIDE, height: SIDE, framerate: 2 },
      new AbortController().signal,
      (output) => {
        timestamps.push(output.timestamp)
        check(
          'export shares the preview look',
          () => (output.timestamp === 0 ? [86, 168, 96] : [80, 168, 112]),
          output,
          6
        )
        return Promise.resolve()
      }
    )
    if (timestamps.join(',') !== '0,500000')
      wrong.push(`unexpected exported frames: ${timestamps.join(',')}`)
    return wrong
  } finally {
    bitmap.close()
    keyedBitmap.close()
    renderer.dispose()
  }
}
