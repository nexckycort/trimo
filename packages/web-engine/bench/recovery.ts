import { createProject, insertClips, toEngineTimeline } from '@trimo/core'
import { createEngine, type FrameEvent } from '../src/index.ts'
import {
  mountCanvas,
  nextAnimation,
  now,
  round,
  sleep,
  watchFrames,
} from './harness.ts'
import { durationUs, loadFixture } from './media.ts'

const CLIP_US = 1_000_001

const makeImage = async () => {
  const canvas = new OffscreenCanvas(2400, 1600)
  const context = canvas.getContext('2d')!
  context.fillStyle = '#5b3241'
  context.fillRect(0, 0, canvas.width, canvas.height)
  return canvas.convertToBlob({ type: 'image/png' })
}

const asset = (index: number, kind: 'video' | 'image') => ({
  clipId: `clip-${index}`,
  asset: {
    id: `asset-${index}`,
    uri: `media-${index}`,
    kind,
    width: 1920,
    height: 1080,
    durationUs: kind === 'video' ? durationUs : 0,
  },
})

const buildTimeline = () => {
  const project = insertClips(
    createProject({ id: 'recovery', name: 'Recovery', now: 0 }),
    [
      asset(0, 'video'),
      asset(1, 'video'),
      asset(2, 'image'),
      asset(3, 'video'),
    ],
    0
  )
  return toEngineTimeline({
    ...project,
    clips: project.clips.map((clip) => ({ ...clip, inUs: 0, outUs: CLIP_US })),
  })
}

const playUntil = async (
  engine: ReturnType<typeof createEngine>,
  timeUs: number,
  limitMs: number
) => {
  const started = now()
  while (engine.readTime() < timeUs && now() - started < limitMs)
    // oxlint-disable-next-line eslint/no-await-in-loop -- Observe the clock once per animation frame.
    await nextAnimation()
  return engine.readTime() >= timeUs
}

export const benchmarkRecovery = async () => {
  const fixture = await loadFixture(1920, 1080, true)
  const image = await makeImage()
  const engine = createEngine(mountCanvas(960, 540))
  const frames = watchFrames(engine)
  const errors: string[] = []
  engine.onError((error) => errors.push(error.message))
  const shown: FrameEvent[] = []
  frames.listen((frame) => shown.push(frame))
  try {
    const timeline = buildTimeline()
    engine.setTimeline(timeline, {
      'media-0': fixture,
      'media-1': new Blob(['not a video'], { type: 'video/mp4' }),
      'media-2': image,
      'media-3': new Blob([fixture], { type: fixture.type }),
    })
    await sleep(300)
    engine.play()
    const reachedImage = await playUntil(engine, 2_300_000, 6_000)
    const stats = await engine.stats()
    engine.resize(640, 360)
    const reachedEnd = await playUntil(engine, timeline.durationUs, 6_000)
    const inBrokenClip = shown.filter(
      (frame) => frame.clipIndex === 1 && frame.timeUs > 0
    )
    engine.seek(500_000)
    await sleep(300)
    const stayedPausedAfterEnd = engine.readTime() === 500_000
    const crash = await crashGpu(engine, shown)
    return {
      errors,
      reachedImage,
      reachedEnd,
      stayedPausedAfterEnd,
      brokenClipFrames: inBrokenClip.length,
      brokenClipShowsBackground:
        inBrokenClip.length > 0 &&
        inBrokenClip.every((frame) => frame.sourceTimeUs === null),
      imageBytes: stats.imageBytes,
      ...crash,
    }
  } finally {
    await engine.dispose()
  }
}

const crashGpu = async (
  engine: ReturnType<typeof createEngine>,
  shown: FrameEvent[]
) => {
  if (!window.crashGpu) return { gpuCrash: 'skipped' }
  engine.play()
  await sleep(500)
  const crashedAt = now()
  await window.crashGpu()
  const recovered = await new Promise<FrameEvent | undefined>((resolve) => {
    const check = () => {
      const frame = shown.findLast(
        (candidate) =>
          candidate.submittedAtMs > crashedAt + 50 &&
          candidate.sourceTimeUs !== null
      )
      if (frame || now() - crashedAt > 8_000) {
        resolve(frame)
        return
      }
      setTimeout(check, 20)
    }
    check()
  })
  engine.pause()
  return {
    gpuCrashRecoveredMs: recovered
      ? round(recovered.submittedAtMs - crashedAt)
      : null,
  }
}

declare global {
  interface Window {
    crashGpu?: () => Promise<void>
  }
}
