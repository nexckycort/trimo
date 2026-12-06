import {
  createProject,
  type EngineTimeline,
  insertClips,
  toEngineTimeline,
} from '@trimo/core'
import {
  BufferTarget,
  CanvasSource,
  Mp4OutputFormat,
  Output,
  QUALITY_HIGH,
} from 'mediabunny'
import { FrameStream } from '../../decode.ts'
import { createRenderer } from '../../renderer.ts'
import { planCuts } from '../../scheduling.ts'
import { createComposeFrame, type Layer, overlaySlot } from '../layers.ts'
import { createScenePlan, planOverlays, planScene } from '../scene.ts'
import { goldenScenes, PATTERNS } from './scenes.ts'

const bitmap = (key: string) => {
  const pattern = PATTERNS[key]!
  const data = new ImageData(pattern.width, pattern.height)
  for (let y = 0; y < pattern.height; y++)
    for (let x = 0; x < pattern.width; x++) {
      const color = pattern.color(
        (x + 0.5) / pattern.width,
        (y + 0.5) / pattern.height
      )
      data.data.set(
        color.map((channel) => Math.round(channel * 255)),
        (y * pattern.width + x) * 4
      )
    }
  return createImageBitmap(data, { premultiplyAlpha: 'none' })
}

const encode = (pixels: Uint8ClampedArray) => {
  const chunks: string[] = []
  for (let offset = 0; offset < pixels.length; offset += 0x8000)
    chunks.push(
      String.fromCharCode(...pixels.subarray(offset, offset + 0x8000))
    )
  return btoa(chunks.join(''))
}

const draw = async (
  timeline: EngineTimeline,
  timeUs: number,
  width: number,
  height: number,
  pictures: (
    renderer: Awaited<ReturnType<typeof createRenderer>>
  ) => Promise<Record<string, Layer>>
) => {
  const canvas = new OffscreenCanvas(width, height)
  const renderer = await createRenderer(canvas)
  try {
    renderer.configure(timeline)
    const layers = await pictures(renderer)
    const plan = planScene(
      createScenePlan(),
      planCuts(timeline.segments),
      timeline.segments.map((segment) => segment.transition),
      planOverlays(timeline.overlays),
      timeUs
    )
    const frame = createComposeFrame()
    frame.timeUs = timeUs
    frame.mainCount = plan.mainCount
    frame.transition = plan.transition
    frame.progress = plan.progress
    frame.overlayCount = plan.overlayCount
    plan.main.slice(0, plan.mainCount).forEach((index, slot) => {
      const segment = timeline.segments[index]!
      frame.main[slot] = { segment, picture: layers[segment.uri] }
    })
    plan.overlays.slice(0, plan.overlayCount).forEach((index, slot) => {
      const overlay = timeline.overlays[index]!
      const layer = overlaySlot(frame, slot)
      layer.overlay = overlay
      layer.picture = layers[overlay.uri]
    })
    renderer.draw(frame)
    const output = new VideoFrame(canvas, { timestamp: 0 })
    const context = new OffscreenCanvas(width, height).getContext('2d')!
    context.drawImage(output, 0, 0)
    output.close()
    return encode(context.getImageData(0, 0, width, height).data)
  } finally {
    renderer.dispose()
  }
}

const renderGolden = (name: string) => {
  const scene = goldenScenes().find((candidate) => candidate.name === name)
  if (!scene) throw new Error(`Unknown scene ${name}`)
  const uris = [
    ...new Set(
      [...scene.timeline.segments, ...scene.timeline.overlays].map(
        (item) => item.uri
      )
    ),
  ]
  return draw(
    scene.timeline,
    scene.timeUs,
    scene.width,
    scene.height,
    async (renderer) =>
      Object.fromEntries(
        await Promise.all(
          uris.map(async (uri) => {
            const image = await bitmap(uri)
            try {
              return [uri, renderer.upload(image)] as const
            } finally {
              image.close()
            }
          })
        )
      )
  )
}

const QUADRANTS = ['#ff0000', '#00ff00', '#0000ff', '#ffffff']

const rotatedVideo = async () => {
  const canvas = new OffscreenCanvas(128, 96)
  const context = canvas.getContext('2d')!
  QUADRANTS.forEach((color, index) => {
    context.fillStyle = color
    context.fillRect((index % 2) * 64, Math.floor(index / 2) * 48, 64, 48)
  })
  const target = new BufferTarget()
  const output = new Output({ target, format: new Mp4OutputFormat() })
  const source = new CanvasSource(canvas, {
    codec: 'avc',
    bitrate: QUALITY_HIGH,
  })
  output.addVideoTrack(source, { frameRate: 30, rotation: 90 })
  await output.start()
  for (let index = 0; index < 30; index++)
    // oxlint-disable-next-line eslint/no-await-in-loop -- Frames are encoded in order.
    await source.add(index / 30, 1 / 30)
  await output.finalize()
  return new Blob([target.buffer!], { type: 'video/mp4' })
}

const renderRotatedVideo = async () => {
  const media = await rotatedVideo()
  const timeline = toEngineTimeline(
    insertClips(
      {
        ...createProject({ id: 'video', name: 'Video', now: 0 }),
        canvas: { width: 1080, height: 1920, fps: 30 },
        background: { kind: 'color', color: '#3366cc' },
      },
      [
        {
          clipId: 'clip',
          asset: {
            id: 'video',
            uri: 'video',
            kind: 'video',
            durationUs: 1_000_000,
            width: 96,
            height: 128,
          },
        },
      ],
      0
    )
  )
  let failure: unknown
  const stream = new FrameStream(
    { key: 'video', media },
    0,
    () => {},
    (error) => {
      failure = error
    }
  )
  try {
    const started = performance.now()
    while (!stream.frameAt(0, true)) {
      if (failure) throw failure
      if (performance.now() - started > 5_000)
        throw new Error('The video never decoded')
      // oxlint-disable-next-line eslint/no-await-in-loop -- Poll until the decoder delivers the first frame.
      await new Promise((resolve) => setTimeout(resolve, 20))
    }
    const frame = stream.frameAt(0, true)
    return await draw(timeline, 0, 108, 192, () =>
      Promise.resolve({
        video: {
          kind: 'video',
          frame,
          aspect: stream.aspect,
          rotation: stream.rotation,
        },
      })
    )
  } finally {
    stream.close()
  }
}

const encodePng = async (base64: string, width: number, height: number) => {
  const pixels = Uint8ClampedArray.from(atob(base64), (char) =>
    char.charCodeAt(0)
  )
  const canvas = new OffscreenCanvas(width, height)
  canvas.getContext('2d')!.putImageData(new ImageData(pixels, width), 0, 0)
  const blob = await canvas.convertToBlob({ type: 'image/png' })
  return encode(new Uint8ClampedArray(await blob.arrayBuffer()))
}

declare global {
  interface Window {
    renderGolden: typeof renderGolden
    renderRotatedVideo: typeof renderRotatedVideo
    encodePng: typeof encodePng
  }
}

window.renderGolden = renderGolden
window.renderRotatedVideo = renderRotatedVideo
window.encodePng = encodePng
