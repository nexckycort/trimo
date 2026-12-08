import {
  createProject,
  insertClips,
  MOTION_TRACK_VERSION,
  type MotionTrack,
  stabilizationOf,
  toEngineTimeline,
} from '@trimo/core'
import { createRenderer } from '../../renderer.ts'
import { composeFrameAt } from './frame.ts'

const WIDTH = 320
const HEIGHT = 180
const FRAME_US = 33_333
const SAMPLES = 60
const URI = 'proxies/shaky.stab-100.json'

export const writeOpfs = async (path: string, text: string) => {
  const parts = path.split('/')
  const name = parts.pop() ?? ''
  const folder = await parts.reduce<Promise<FileSystemDirectoryHandle>>(
    async (parent, part) =>
      (await parent).getDirectoryHandle(part, { create: true }),
    navigator.storage.getDirectory()
  )
  const writable = await (
    await folder.getFileHandle(name, { create: true })
  ).createWritable()
  await writable.write(text)
  await writable.close()
}

const shakyTrack: MotionTrack = {
  version: MOTION_TRACK_VERSION,
  width: WIDTH,
  height: HEIGHT,
  timesUs: Array.from({ length: SAMPLES }, (_, index) => index * FRAME_US),
  dx: Array.from({ length: SAMPLES }, (_, index) =>
    index === 0 ? 0 : index % 2 ? 0.01 : -0.01
  ),
  dy: Array.from({ length: SAMPLES }, () => 0),
  rotation: Array.from({ length: SAMPLES }, () => 0),
  scale: Array.from({ length: SAMPLES }, () => 1),
  confidence: Array.from({ length: SAMPLES }, () => 1),
  cut: Array.from({ length: SAMPLES }, () => false),
}

const shakyFrame = (index: number) => {
  const canvas = new OffscreenCanvas(WIDTH, HEIGHT)
  const context = canvas.getContext('2d')!
  context.fillStyle = '#101010'
  context.fillRect(0, 0, WIDTH, HEIGHT)
  context.fillStyle = '#ffffff'
  context.fillRect(140 + (index % 2) * 0.01 * WIDTH, 70, 40, 40)
  return new VideoFrame(canvas, { timestamp: index * FRAME_US })
}

const markerX = (pixels: Uint8ClampedArray) => {
  let sum = 0
  let weight = 0
  for (let index = 0; index < pixels.length; index += 4) {
    const bright = Math.max(0, pixels[index]! - 128) / 127
    sum += bright * ((index / 4) % WIDTH)
    weight += bright
  }
  return sum / weight
}

export const measureShake = async (stabilized: boolean) => {
  await writeOpfs(URI, JSON.stringify(stabilizationOf(shakyTrack, 1)))
  const plain = toEngineTimeline(
    insertClips(
      {
        ...createProject({ id: 'shaky', name: 'Shaky', now: 0 }),
        canvas: { width: 1920, height: 1080, fps: 30 },
        background: { kind: 'color', color: '#000000' },
      },
      [
        {
          clipId: 'clip',
          asset: {
            id: 'shaky',
            uri: 'shaky',
            kind: 'video',
            durationUs: SAMPLES * FRAME_US,
            width: WIDTH,
            height: HEIGHT,
          },
        },
      ],
      0
    )
  )
  const timeline = stabilized
    ? {
        ...plain,
        segments: plain.segments.map((segment) => ({
          ...segment,
          stabilize: { uri: URI },
        })),
      }
    : plain
  const canvas = new OffscreenCanvas(WIDTH, HEIGHT)
  const renderer = await createRenderer(canvas)
  const reader = new OffscreenCanvas(WIDTH, HEIGHT).getContext('2d', {
    willReadFrequently: true,
  })!
  try {
    await renderer.configure(timeline)
    return Array.from({ length: 30 }, (_, step) => {
      const index = 15 + step
      const frame = shakyFrame(index)
      try {
        renderer.draw(
          composeFrameAt(timeline, index * FRAME_US, {
            shaky: {
              kind: 'video',
              frame,
              aspect: WIDTH / HEIGHT,
              rotation: 0,
            },
          })
        )
        const output = new VideoFrame(canvas, { timestamp: 0 })
        reader.drawImage(output, 0, 0)
        output.close()
        return markerX(reader.getImageData(0, 0, WIDTH, HEIGHT).data)
      } finally {
        frame.close()
      }
    })
  } finally {
    renderer.dispose()
  }
}
