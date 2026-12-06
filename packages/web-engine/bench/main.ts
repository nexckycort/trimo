import { createProject, insertClips, toEngineTimeline } from '@trimo/core'
import { createEngine, createProxy, type FrameEvent } from '../src/index.ts'
import { benchmarkCompose } from './compose.ts'
import { benchmarkExport, checkAudioExport } from './export.ts'
import {
  distribution,
  measureMemory,
  mountCanvas,
  nextAnimation,
  now,
  watchFrames,
} from './harness.ts'
import {
  durationUs,
  fps,
  inspectProxy,
  loadFixture,
  loadReferenceProxy,
} from './media.ts'
import { benchmarkProject } from './project.ts'
import { benchmarkRecovery } from './recovery.ts'
import { benchmarkTexts } from './texts.ts'

const resultView = document.querySelector('pre')!
const frameNumber = (timeUs: number) => Math.round((timeUs * fps) / 1_000_000)

const benchmark = async (blob: Blob, width: number, height: number) => {
  const engine = createEngine(mountCanvas(960, 540))
  const frames = watchFrames(engine)
  try {
    const project = insertClips(
      createProject({ id: 'bench', name: 'Bench', now: 0 }),
      [
        {
          clipId: 'clip',
          asset: {
            id: 'asset',
            uri: 'fixture',
            kind: 'video',
            width,
            height,
            durationUs,
          },
        },
      ],
      0
    )
    const timeline = toEngineTimeline(project)
    const firstFrame = await frames.measure(
      () => engine.setTimeline(timeline, { fixture: blob }),
      (frame) => frame.sourceTimeUs === 0
    )
    let seed = 31921
    const targets = Array.from({ length: 50 }, () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
      return Math.floor((seed / 2 ** 32) * (durationUs - 34_000))
    })
    const measureSeek = async (target: number) => {
      const expected = Math.floor(((target + 0.5) * fps) / 1_000_000)
      const result = await frames.measure(
        () => engine.seek(target),
        (frame) =>
          frame.sourceTimeUs !== null &&
          frameNumber(frame.sourceTimeUs) === expected
      )
      return result.ms
    }
    const seekSamples: number[] = []
    for (const target of targets) {
      // oxlint-disable-next-line eslint/no-await-in-loop -- Each seek must settle before issuing the next.
      seekSamples.push(await measureSeek(target))
    }
    const scrubSamples: number[] = []
    for (let offset = 0; offset < 50; offset += 10) {
      for (const target of targets.slice(offset, offset + 9)) {
        engine.seek(target)
        // oxlint-disable-next-line eslint/no-await-in-loop -- Emit one gesture update per animation frame.
        await nextAnimation()
      }
      // oxlint-disable-next-line eslint/no-await-in-loop -- Wait for the last seek of each gesture.
      scrubSamples.push(await measureSeek(targets[offset + 9]!))
    }
    await frames.measure(
      () => engine.seek(0),
      (frame) => frame.sourceTimeUs === 0
    )
    const start = now()
    const playStart = await frames.measure(
      () => engine.play(),
      (frame) => (frame.sourceTimeUs ?? 0) > 0
    )
    const renderSamples: number[] = []
    const shown = new Set<number>([0])
    const record = (frame: FrameEvent) => {
      if (frame.sourceTimeUs === null) return
      const index = frameNumber(frame.sourceTimeUs)
      if (index >= fps * 10) return
      shown.add(index)
      renderSamples.push(frame.renderMs)
    }
    record(playStart.frame)
    frames.listen(record)
    while (engine.readTime() < 10_000_000 && now() - start < 13_000) {
      if (frames.error) throw frames.error
      // oxlint-disable-next-line eslint/no-await-in-loop -- Observe the worker clock once per animation frame.
      await nextAnimation()
    }
    engine.pause()
    if (frames.error) throw frames.error
    if (engine.readTime() < 10_000_000)
      throw new Error('Playback did not reach ten seconds')
    return {
      firstFrameMs: firstFrame.ms,
      seeksMs: distribution(seekSamples),
      scrubSettleMs: distribution(scrubSamples),
      playStartMs: playStart.ms,
      renderMs: distribution(renderSamples),
      droppedFrames: fps * 10 - shown.size,
      memoryBytes: await measureMemory(),
    }
  } finally {
    await engine.dispose()
  }
}

const runCase = async (
  blob: Blob,
  width: number,
  height: number,
  proxy: boolean,
  reference: boolean
) => {
  const started = performance.now()
  const media = proxy
    ? await (reference
        ? loadReferenceProxy(width, height)
        : createProxy(`bench-${width}`, blob))
    : blob
  const proxyMs = proxy && !reference ? performance.now() - started : undefined
  const proxyInfo = proxy ? await inspectProxy(media) : undefined
  return { proxyMs, proxyInfo, ...(await benchmark(media, width, height)) }
}

const attempt = async <T>(work: () => Promise<T>) => {
  try {
    return await work()
  } catch (error) {
    return { error: error instanceof Error ? error.message : String(error) }
  }
}

const run = async (options: {
  referenceProxies?: boolean
  only?: string | undefined
}) => {
  if (!crossOriginIsolated)
    throw new Error('Cross-origin isolation is unavailable')
  const adapter = await navigator.gpu?.requestAdapter()
  if (!adapter) throw new Error('No WebGPU adapter')
  const gpu = {
    vendor: adapter.info.vendor,
    architecture: adapter.info.architecture,
    device: adapter.info.device,
    description: adapter.info.description,
    fallback: adapter.info.isFallbackAdapter,
  }
  const cases: Record<string, unknown> = {}
  const runs = (name: string) => !options.only || options.only === name
  if (runs('clips')) {
    for (const width of [1920, 3840]) {
      const height = (width * 9) / 16
      // oxlint-disable-next-line eslint/no-await-in-loop -- Run one fixture at a time to avoid contention.
      const blob = await loadFixture(width, height)
      for (const proxy of [false, true]) {
        const kind = options.referenceProxies ? 'reference proxy' : 'proxy'
        const key = `${width}x${height} ${proxy ? kind : 'original'}`
        resultView.textContent = `Running ${key}…`
        // oxlint-disable-next-line eslint/no-await-in-loop -- Measure one playback session at a time.
        cases[key] = await attempt(() =>
          runCase(blob, width, height, proxy, options.referenceProxies ?? false)
        )
      }
    }
  }
  if (runs('project')) {
    resultView.textContent = 'Running the 10-clip project…'
    cases['10-clip 1080p project'] = await attempt(() =>
      benchmarkProject(false)
    )
    resultView.textContent = 'Running the 10-clip project on proxies…'
    cases['10-clip 1080p project, proxies'] = await attempt(() =>
      benchmarkProject(true)
    )
    resultView.textContent = 'Running recovery…'
    cases.recovery = await attempt(benchmarkRecovery)
  }
  if (runs('compose')) {
    resultView.textContent = 'Running transitions and overlays…'
    cases['transitions and 3 overlays, 1080p'] = await attempt(() =>
      benchmarkCompose(false)
    )
    resultView.textContent = 'Running transitions and overlays on proxies…'
    cases['transitions and 3 overlays, proxies'] = await attempt(() =>
      benchmarkCompose(true)
    )
  }
  if (runs('texts')) {
    resultView.textContent = 'Running 20 texts and captions…'
    cases['20 texts and captions'] = await attempt(benchmarkTexts)
  }
  const results = { gpu, crossOriginIsolated, cases }
  resultView.textContent = JSON.stringify(results, null, 2)
  return results
}

declare global {
  interface Window {
    runBenchmark: typeof run
    runExportBenchmark: typeof benchmarkExport
    checkAudioExport: typeof checkAudioExport
    sampleBrowserMemory?: () => Promise<number | null>
  }
}

window.runBenchmark = run
window.runExportBenchmark = benchmarkExport
window.checkAudioExport = checkAudioExport
document.querySelector('button')!.addEventListener('click', () => {
  run({}).catch((error: Error) => {
    resultView.textContent = error.message
  })
})
