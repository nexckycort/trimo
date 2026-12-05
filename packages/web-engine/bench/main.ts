import { createProject, insertClips, toEngineTimeline } from '@trimo/core'
import { createEngine, createProxy, type FrameEvent } from '../src/index.ts'
import { benchmarkExport, checkAudioExport } from './export.ts'
import {
  durationUs,
  fps,
  inspectProxy,
  loadFixture,
  loadReferenceProxy,
} from './media.ts'

const resultView = document.querySelector('pre')!
const preview = document.querySelector('#preview')!

const distribution = (samples: number[]) => {
  const sorted = [...samples].sort((a, b) => a - b)
  const percentile = (p: number) =>
    Math.round(sorted[Math.ceil(p * sorted.length) - 1]! * 100) / 100
  return { p50: percentile(0.5), p95: percentile(0.95), p99: percentile(0.99) }
}

const now = () => performance.timeOrigin + performance.now()
const frameNumber = (timeUs: number) => Math.round((timeUs * fps) / 1_000_000)
const nextAnimation = () =>
  new Promise<number>((resolve) => requestAnimationFrame(resolve))

const measureMemory = async () => {
  const performanceWithMemory = performance as Performance & {
    measureUserAgentSpecificMemory?: () => Promise<{ bytes: number }>
  }
  if (!performanceWithMemory.measureUserAgentSpecificMemory) return null
  return Promise.race([
    performanceWithMemory.measureUserAgentSpecificMemory().then(
      (result) => result.bytes,
      () => null
    ),
    new Promise<null>((resolve) => setTimeout(() => resolve(null), 5_000)),
  ])
}

const benchmark = async (blob: Blob, width: number, height: number) => {
  const canvas = document.createElement('canvas')
  canvas.width = 960
  canvas.height = 540
  preview.replaceChildren(canvas)
  const engine = createEngine(canvas)
  let wait: ((frame: FrameEvent) => void) | undefined
  let rejectFrame: ((error: Error) => void) | undefined
  let error: Error | undefined
  engine.onFrame((frame) => wait?.(frame))
  engine.onError((failure) => {
    error = failure
    rejectFrame?.(failure)
  })

  const measure = (
    action: () => void,
    predicate: (frame: FrameEvent) => boolean = () => true
  ) =>
    new Promise<number>((resolve, reject) => {
      if (error) {
        reject(error)
        return
      }
      const timer = setTimeout(
        () => reject(new Error('Timed out waiting for a frame')),
        8_000
      )
      rejectFrame = (failure) => {
        clearTimeout(timer)
        reject(failure)
      }
      const started = now()
      wait = (frame) => {
        if (!predicate(frame)) return
        clearTimeout(timer)
        wait = undefined
        rejectFrame = undefined
        resolve(frame.submittedAtMs - started)
      }
      action()
    })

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
    const firstFrameMs = await measure(
      () => engine.setTimeline(timeline, { fixture: blob }),
      (frame) => frame.sourceTimeUs === 0
    )
    let seed = 31921
    const targets = Array.from({ length: 50 }, () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
      return Math.floor((seed / 2 ** 32) * (durationUs - 34_000))
    })
    const measureSeek = (target: number) => {
      const expected = Math.floor(((target + 0.5) * fps) / 1_000_000)
      return measure(
        () => engine.seek(target),
        (frame) =>
          frame.sourceTimeUs !== null &&
          frameNumber(frame.sourceTimeUs) === expected
      )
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
    await measure(
      () => engine.seek(0),
      (frame) => frame.sourceTimeUs === 0
    )
    const start = now()
    let firstPlaybackFrame: FrameEvent | undefined
    const playStartMs = await measure(
      () => engine.play(),
      (frame) => {
        if ((frame.sourceTimeUs ?? 0) <= 0) return false
        firstPlaybackFrame = frame
        return true
      }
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
    if (firstPlaybackFrame) record(firstPlaybackFrame)
    wait = record
    while (engine.readTime() < 10_000_000 && now() - start < 13_000) {
      if (error) throw error
      // oxlint-disable-next-line eslint/no-await-in-loop -- Observe the worker clock once per animation frame.
      await nextAnimation()
    }
    engine.pause()
    if (error) throw error
    if (engine.readTime() < 10_000_000)
      throw new Error('Playback did not reach ten seconds')
    return {
      firstFrameMs,
      seeksMs: distribution(seekSamples),
      scrubSettleMs: {
        ...distribution(scrubSamples),
        max: Math.max(...scrubSamples),
      },
      playStartMs,
      renderMs: distribution(renderSamples),
      droppedFrames: fps * 10 - shown.size,
      memoryBytes: await measureMemory(),
    }
  } finally {
    await engine.dispose()
  }
}

const run = async (referenceProxies = false) => {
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
  const cases: Record<
    string,
    Awaited<ReturnType<typeof runCase>> | { error: string }
  > = {}
  for (const width of [1920, 3840]) {
    const height = (width * 9) / 16
    // oxlint-disable-next-line eslint/no-await-in-loop -- Run one fixture at a time to avoid contention.
    const blob = await loadFixture(width, height)
    for (const proxy of [false, true]) {
      const key = `${width}x${height} ${proxy ? (referenceProxies ? 'reference proxy' : 'proxy') : 'original'}`
      resultView.textContent = `Running ${key}…`
      try {
        // oxlint-disable-next-line eslint/no-await-in-loop -- Measure one playback session at a time.
        cases[key] = await runCase(blob, width, height, proxy, referenceProxies)
      } catch (error) {
        cases[key] = {
          error: error instanceof Error ? error.message : String(error),
        }
      }
    }
  }
  const results = { gpu, crossOriginIsolated, cases }
  resultView.textContent = JSON.stringify(results, null, 2)
  return results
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

declare global {
  interface Window {
    runBenchmark: typeof run
    runExportBenchmark: typeof benchmarkExport
    checkAudioExport: typeof checkAudioExport
  }
}

window.runBenchmark = run
window.runExportBenchmark = benchmarkExport
window.checkAudioExport = checkAudioExport
document.querySelector('button')!.addEventListener('click', () => {
  void run().catch((error: Error) => {
    resultView.textContent = error.message
  })
})
