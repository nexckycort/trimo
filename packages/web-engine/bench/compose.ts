import {
  addKeyframe,
  addOverlay,
  type Asset,
  createProject,
  defaultExportSettings,
  insertClips,
  type Project,
  setBackground,
  setClipTransformAt,
  setOverlayBlend,
  setTransformAt,
  setTransition,
  toEngineTimeline,
  toExportRequest,
} from '@trimo/core'
import { ALL_FORMATS, BlobSource, Input } from 'mediabunny'
import {
  createEngine,
  createProxy,
  exportVideo,
  releaseExport,
} from '../src/index.ts'
import {
  distribution,
  measureMemory,
  mountCanvas,
  nextAnimation,
  now,
  round,
  watchFrames,
} from './harness.ts'
import { durationUs, fps, loadFixture } from './media.ts'

const CLIPS = 4
const CLIP_US = 3_000_000
const KINDS = ['dissolve', 'slideLeft', 'wipe'] as const

const video = (uri: string): Asset => ({
  id: uri,
  uri,
  kind: 'video',
  width: 1920,
  height: 1080,
  durationUs,
})

const buildProject = (): Project => {
  const clips = insertClips(
    createProject({ id: 'bench-compose', name: 'Bench compose', now: 0 }),
    Array.from({ length: CLIPS }, (_, index) => ({
      clipId: `clip-${index}`,
      asset: video(`media-${index}`),
    })),
    0
  )
  const trimmed: Project = {
    ...clips,
    clips: clips.clips.map((clip, index) => ({
      ...clip,
      inUs: index * 2_000_000,
      outUs: index * 2_000_000 + CLIP_US,
    })),
  }
  const joined = KINDS.reduce<Project>(
    (project, kind, index) =>
      setTransition(project, `clip-${index}`, { kind, durationUs: 1_000_000 }),
    trimmed
  )
  const framed = setClipTransformAt(
    setBackground(joined, { kind: 'blur', amount: 0.5 }),
    'clip-1',
    0,
    { scale: 0.8, rotation: 5 }
  )
  const moving = setTransformAt(
    addKeyframe(
      addOverlay(framed, video('overlay-video'), 'moving', 0),
      { kind: 'overlay', id: 'moving' },
      0
    ),
    'moving',
    8_000_000,
    { x: 0.8, y: 0.25, rotation: 30, scale: 0.35 }
  )
  const sticker = setTransformAt(
    addOverlay(
      moving,
      { ...video('sticker'), kind: 'image', width: 512, height: 512 },
      'sticker',
      500_000
    ),
    'sticker',
    0,
    { x: 0.2, y: 0.75, scale: 0.25 }
  )
  const screen = setOverlayBlend(
    setTransformAt(
      addOverlay(sticker, video('overlay-screen'), 'screen', 1_000_000),
      'screen',
      0,
      { x: 0.7, y: 0.7, scale: 0.4 }
    ),
    'screen',
    'screen'
  )
  return {
    ...screen,
    overlays: screen.overlays.map((overlay) =>
      overlay.id === 'sticker' ? { ...overlay, outUs: 8_000_000 } : overlay
    ),
  }
}

const stickerImage = async () => {
  const canvas = new OffscreenCanvas(512, 512)
  const context = canvas.getContext('2d')!
  context.fillStyle = '#f2c94c'
  context.beginPath()
  context.arc(256, 256, 240, 0, Math.PI * 2)
  context.fill()
  return canvas.convertToBlob({ type: 'image/png' })
}

const copy = (blob: Blob) => new Blob([blob], { type: blob.type })

const preview = async (
  project: Project,
  sources: Parameters<ReturnType<typeof createEngine>['setTimeline']>[1]
) => {
  const timeline = toEngineTimeline(project)
  const engine = createEngine(mountCanvas(960, 540))
  const frames = watchFrames(engine)
  try {
    const open = await frames.measure(() =>
      engine.setTimeline(timeline, sources)
    )
    const playStart = await frames.measure(
      () => engine.play(),
      (frame) => frame.timeUs > 0
    )
    const shown = new Set<number>()
    const renders: number[] = []
    let previous = 0
    let longestGapMs = 0
    const stop = frames.listen((frame) => {
      shown.add(Math.round((frame.timeUs * fps) / 1_000_000))
      renders.push(frame.renderMs)
      if (previous)
        longestGapMs = Math.max(longestGapMs, frame.submittedAtMs - previous)
      previous = frame.submittedAtMs
    })
    const started = now()
    while (
      engine.readTime() < timeline.durationUs - 200_000 &&
      now() - started < 15_000
    ) {
      if (frames.error) throw frames.error
      // oxlint-disable-next-line eslint/no-await-in-loop -- Observe the clock once per animation frame.
      await nextAnimation()
    }
    stop()
    const stats = await engine.stats()
    engine.pause()
    if (frames.error) throw frames.error
    const first = Math.round(fps / 2)
    const last = Math.floor(((timeline.durationUs - 300_000) * fps) / 1e6)
    const expected = Array.from(
      { length: last - first + 1 },
      (_, index) => first + index
    )
    return {
      openMs: round(open.ms),
      playStartMs: round(playStart.ms),
      renderMs: distribution(renders),
      droppedFrames: expected.filter((index) => !shown.has(index)).length,
      checkedFrames: expected.length,
      longestFrameGapMs: round(longestGapMs),
      stats,
      memoryBytes: await measureMemory(),
    }
  } finally {
    await engine.dispose()
  }
}

const exported = async (project: Project, sources: Record<string, Blob>) => {
  const request = toExportRequest(project, defaultExportSettings(project))
  const started = performance.now()
  const file = await exportVideo(request.timeline, sources, request.options)
  const wallTimeMs = performance.now() - started
  const input = new Input({
    formats: ALL_FORMATS,
    source: new BlobSource(file),
  })
  try {
    const track = await input.getPrimaryVideoTrack()
    if (!track) throw new Error('Export has no video track')
    const { packetCount } = await track.computePacketStats()
    const seconds = request.timeline.durationUs / 1_000_000
    return {
      width: track.displayWidth,
      height: track.displayHeight,
      frames: packetCount,
      wallTimeMs: round(wallTimeMs),
      framesPerSecond: round(packetCount / (wallTimeMs / 1000)),
      realtime: round((seconds * 1000) / wallTimeMs),
    }
  } finally {
    input.dispose()
    await releaseExport(file)
  }
}

export const benchmarkCompose = async (proxies: boolean) => {
  const fixture = await loadFixture(1920, 1080, true)
  const proxy = proxies ? await createProxy('bench-compose', fixture) : null
  const sticker = await stickerImage()
  const uris = [
    ...Array.from({ length: CLIPS }, (_, index) => `media-${index}`),
    'overlay-video',
    'overlay-screen',
  ]
  const project = buildProject()
  const result = await preview(project, {
    ...Object.fromEntries(
      uris.map((uri) => [
        uri,
        proxy ? { original: copy(fixture), proxy: copy(proxy) } : copy(fixture),
      ])
    ),
    sticker,
  })
  if (proxies) return { preview: result }
  return {
    preview: result,
    export: await exported(project, {
      ...Object.fromEntries(uris.map((uri) => [uri, copy(fixture)])),
      sticker,
    }),
  }
}
