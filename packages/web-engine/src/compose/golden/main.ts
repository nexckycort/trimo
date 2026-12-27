import {
  addOverlay,
  createProject,
  type EngineTimeline,
  insertClips,
  setClipEffect,
  setTransformAt,
  STABILIZATION_VERSION,
  trimOverlay,
  toEngineTimeline,
} from '@trimo/core'
import {
  createTransport,
  EPOCH,
  PLAYING,
  REQUESTED_FRAME,
} from '@trimo/web-audio/transport'
import {
  BufferTarget,
  CanvasSource,
  Mp4OutputFormat,
  Output,
  QUALITY_HIGH,
} from 'mediabunny'
import { createDecodePriority } from '../../activity.ts'
import { createClock } from '../../clock.ts'
import { FrameStream } from '../../decode.ts'
import type { Command, WorkerEvent } from '../../protocol.ts'
import { createRenderer } from '../../renderer.ts'
import type { Layer } from '../layers.ts'
import { composeFrameAt, patternMattes, uploadPatterns } from './frame.ts'
import { exportStill, cancelMotion } from './jobs.ts'
import { goldenScenes } from './scenes.ts'
import { measureShake, writeOpfs } from './steady.ts'

const encode = (pixels: Uint8ClampedArray) =>
  new Uint8Array(pixels.buffer, pixels.byteOffset, pixels.byteLength).toBase64()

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
  const mattes = await patternMattes(timeline)
  try {
    await renderer.configure(timeline)
    const layers = await pictures(renderer)
    renderer.device.pushErrorScope('validation')
    renderer.draw(composeFrameAt(timeline, timeUs, layers, mattes))
    const error = await renderer.device.popErrorScope()
    if (error) throw new Error(error.message)
    const output = new VideoFrame(canvas, { timestamp: 0 })
    const context = new OffscreenCanvas(width, height).getContext('2d')!
    context.drawImage(output, 0, 0)
    output.close()
    return encode(context.getImageData(0, 0, width, height).data)
  } finally {
    renderer.dispose()
    Object.values(mattes).forEach((matte) => matte.close())
  }
}

const renderGolden = async (
  name: string,
  effect?: 'glitch' | 'vhs' | 'sparkle'
) => {
  const scene = goldenScenes().find((candidate) => candidate.name === name)
  if (!scene) throw new Error(`Unknown scene ${name}`)
  await Promise.all(
    Object.entries(scene.stabilizations ?? {}).map(([path, file]) =>
      writeOpfs(path, JSON.stringify(file))
    )
  )
  if (effect)
    scene.timeline.segments[0]!.effect = { kind: effect, intensity: 1 }
  return draw(
    scene.timeline,
    scene.timeUs,
    scene.width,
    scene.height,
    (renderer) => uploadPatterns(renderer, scene.timeline)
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

const ROTATED_STABILIZATION = 'proxies/rotated.stab-100.json'

const renderRotatedVideo = async (shiftRight = 0) => {
  const media = await rotatedVideo()
  await writeOpfs(
    ROTATED_STABILIZATION,
    JSON.stringify({
      version: STABILIZATION_VERSION,
      zoom: 1,
      timesUs: [0],
      tx: [shiftRight],
      ty: [0],
      rotation: [0],
      scale: [1],
    })
  )
  const unstabilized = toEngineTimeline(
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
  const timeline = {
    ...unstabilized,
    segments: unstabilized.segments.map((segment) => ({
      ...segment,
      stabilize: shiftRight ? { uri: ROTATED_STABILIZATION } : null,
    })),
  }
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
  const pixels = new Uint8ClampedArray(Uint8Array.fromBase64(base64).buffer)
  const canvas = new OffscreenCanvas(width, height)
  canvas.getContext('2d')!.putImageData(new ImageData(pixels, width), 0, 0)
  const blob = await canvas.convertToBlob({ type: 'image/png' })
  return encode(new Uint8ClampedArray(await blob.arrayBuffer()))
}

const renderStillPlayback = async (scenario: 'overlays' | 'flash') => {
  const asset = {
    id: 'still',
    uri: 'still',
    kind: 'image' as const,
    durationUs: 0,
    width: 16,
    height: 16,
  }
  const original = insertClips(
    createProject({ id: 'adjacent', name: 'Adjacent', now: 0 }),
    [{ clipId: 'main', asset }],
    0
  )
  const first = setTransformAt(
    trimOverlay(
      addOverlay(original, asset, 'first', 0),
      'first',
      'end',
      -2_000_000
    ),
    'first',
    0,
    { x: 0.25, scale: 0.25 }
  )
  const timeline = toEngineTimeline(
    scenario === 'flash'
      ? setClipEffect(original, 'main', 'flash')
      : setTransformAt(
          addOverlay(first, asset, 'second', 1_000_000),
          'second',
          1_000_000,
          {
            x: 0.75,
            scale: 0.25,
          }
        )
  )
  const image = new OffscreenCanvas(16, 16)
  image.getContext('2d')!.fillRect(0, 0, 16, 16)
  const media = await image.convertToBlob()
  const worker = new Worker(
    new URL('../../engine.worker.ts', import.meta.url),
    {
      type: 'module',
    }
  )
  const send = (command: Command, transfer: Transferable[] = []) =>
    worker.postMessage(command, transfer)
  const canvas = document.createElement('canvas').transferControlToOffscreen()
  const clock = createClock()
  const transport = createTransport()
  try {
    await new Promise<void>((resolve, reject) => {
      const timeout = setTimeout(
        () => reject(new Error('Playback never redrew the still')),
        5_000
      )
      worker.addEventListener('error', () => {
        clearTimeout(timeout)
        reject(new Error('The preview worker failed'))
      })
      worker.addEventListener('message', (event: MessageEvent<WorkerEvent>) => {
        if (event.data.type === 'error') {
          clearTimeout(timeout)
          reject(new Error(event.data.message))
        }
        if (event.data.type !== 'frame') return
        if (event.data.frame.timeUs >= 1_000_000) {
          clearTimeout(timeout)
          resolve()
          return
        }
        Atomics.store(transport, REQUESTED_FRAME, 48_000)
        Atomics.store(transport, EPOCH, 1)
        Atomics.store(transport, PLAYING, 1)
        send({ type: 'play', hold: 0 })
      })
      send(
        {
          type: 'init',
          canvas,
          clock: clock.buffer,
          transport: transport.buffer,
          decodePriority: createDecodePriority().buffer,
          rate: 48_000,
        },
        [canvas]
      )
      send({ type: 'frames', enabled: true })
      send({
        type: 'timeline',
        timeline,
        sources: { still: { key: 'still', media } },
        requestId: 1,
      })
    })
  } finally {
    worker.terminate()
  }
}

declare global {
  interface Window {
    exportStill: typeof exportStill
    cancelMotion: typeof cancelMotion
    renderGolden: typeof renderGolden
    renderRotatedVideo: typeof renderRotatedVideo
    encodePng: typeof encodePng
    renderStillPlayback: typeof renderStillPlayback
    measureShake: typeof measureShake
  }
}

window.renderGolden = renderGolden
window.renderRotatedVideo = renderRotatedVideo
window.encodePng = encodePng
window.renderStillPlayback = renderStillPlayback
window.measureShake = measureShake

window.exportStill = exportStill
window.cancelMotion = cancelMotion
