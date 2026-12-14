import { mkdir } from 'node:fs/promises'
import type { FrameEvent } from '@trimo/web-engine'
import { type Page, chromium } from 'playwright'
import { build, preview } from 'vite'
import type { edit } from '../src/editor/editor-store'
import type { playbackStore } from '../src/editor/playback'
import { gapStats } from './import-stats'

const root = `${import.meta.dir}/..`
const benchDir = `${root}/node_modules/.import-bench`
const outDir = `${benchDir}/dist`
const fixtures = `${benchDir}/fixtures`
const CLIPS = 6
const CLIP_SECONDS = 8
const headed = process.argv.includes('--headed')
const trace = process.argv.includes('--trace')
const idle = process.argv.includes('--idle')
const playback = process.argv.includes('--playback')
const inUs = process.argv.includes('--trimmed') ? 700_000 : 0
const passes = process.argv.includes('--sustained') ? 5 : 1
const PLAYBACK_MS = 10_000
const executablePath = process.env.TRIMO_CHROMIUM_PATH
if (!executablePath)
  throw new Error(
    "Set TRIMO_CHROMIUM_PATH to a system Chrome: Playwright's Chromium can't decode H.264"
  )

const clips = Array.from(
  { length: CLIPS },
  (_, index) => `${fixtures}/uhd${index + 1}.mp4`
)

await mkdir(fixtures, { recursive: true })
for (const [index, path] of clips.entries()) {
  if (await Bun.file(path).exists()) continue
  // oxlint-disable-next-line eslint/no-await-in-loop -- one 4K encode at a time keeps the machine's memory in check.
  await Bun.$`ffmpeg -hide_banner -loglevel error -y -f lavfi -i ${`testsrc2=s=3840x2160:r=30,hue=h=${index * 60}`} -f lavfi -i ${`sine=frequency=${220 * (index + 1)}:sample_rate=48000`} -t ${CLIP_SECONDS} -map 0:v -map 1:a -c:v libx264 -threads 4 -preset veryfast -pix_fmt yuv420p -g 30 -bf 2 -b:v 40M -c:a aac -b:a 128k -shortest -movflags +faststart ${path}`
}

process.env.VITE_EDITOR_BENCH = 'true'
await build({ root, logLevel: 'warn', build: { outDir, emptyOutDir: true } })
const server = await preview({
  root,
  build: { outDir },
  preview: { port: 0, strictPort: false },
})
const origin = server.resolvedUrls?.local[0]
if (!origin) {
  await server.close()
  throw new Error('The import benchmark server did not expose a local URL')
}

const instrument = () => {
  const state = {
    frames: [] as number[],
    longTasks: [] as { start: number; duration: number }[],
    engineFrames: [] as FrameEvent[],
    playAt: null as number | null,
    stopAt: null as number | null,
    firstProxyDuringPlaybackMs: null as number | null,
    proxiesDuringPlayback: 0,
    proxiesAtPlay: 0,
  }
  Object.assign(window, { trimoImportBench: state })
  new PerformanceObserver((list) =>
    list.getEntries().forEach((entry) =>
      state.longTasks.push({
        start: entry.startTime,
        duration: entry.duration,
      })
    )
  ).observe({ type: 'longtask', buffered: true })
  const tick = (time: number) => {
    state.frames.push(time)
    requestAnimationFrame(tick)
  }
  requestAnimationFrame(tick)
}

declare global {
  interface Window {
    trimoImportBench: {
      frames: number[]
      longTasks: { start: number; duration: number }[]
      engineFrames: FrameEvent[]
      playAt: number | null
      stopAt: number | null
      firstProxyDuringPlaybackMs: number | null
      proxiesDuringPlayback: number
      proxiesAtPlay: number
    }
    trimoEngine: {
      onFrame: (listener: (frame: FrameEvent) => void) => void
    }
    trimoEdit: typeof edit
    trimoEditorStore: {
      state: { history: { present: { clips: unknown[] } } }
    }
    trimoPlayback: typeof playbackStore
  }
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

const proxiesDone = (page: Page) =>
  page.evaluate(async () => {
    const storage = await navigator.storage.getDirectory()
    const proxies = await storage
      .getDirectoryHandle('proxies')
      .catch(() => null)
    if (!proxies) return 0
    const sizes: number[] = []
    for await (const handle of proxies.values())
      if (handle.kind === 'file' && !handle.name.endsWith('.crswap'))
        sizes.push((await handle.getFile()).size)
    const ready = sizes.filter((size) => size > 0).length
    const state = window.trimoImportBench
    const completed = ready - state.proxiesAtPlay
    if (
      completed > 0 &&
      state.playAt !== null &&
      window.trimoPlayback.state.playing
    ) {
      state.firstProxyDuringPlaybackMs ??= Math.round(
        performance.now() - state.playAt
      )
      state.proxiesDuringPlayback = completed
    }
    return ready
  })

const windowed = (times: readonly number[], fromMs: number, toMs: number) =>
  gapStats(times.filter((time) => time >= fromMs && time <= toMs))

const startTrace = (page: Page, file: string) =>
  browser.startTracing(page, {
    path: `${benchDir}/${file}`,
    categories: [
      'devtools.timeline',
      'disabled-by-default-devtools.timeline',
      'disabled-by-default-devtools.timeline.frame',
      'toplevel',
      'v8.execute',
      'blink.user_timing',
      'gpu',
      'media',
    ],
  })

const playProxies = async (page: Page) => {
  const play = page.getByRole('button', { name: 'Play' })
  const pause = page.getByRole('button', { name: 'Pause' })
  if (await pause.isVisible()) await pause.click()
  await page.keyboard.press('Home')
  await sleep(2000)
  await play.click()
  const playMs = await page.evaluate(() => performance.now())
  await sleep(1000)
  if (trace) await startTrace(page, 'playback-trace.json')
  const fromMs = await page.evaluate(() => performance.now())
  await sleep(PLAYBACK_MS)
  const toMs = await page.evaluate(() => performance.now())
  if (trace) await browser.stopTracing()
  return { playMs, fromMs, toMs }
}

const browser = await chromium.launch({
  executablePath,
  headless: !headed,
  args: [
    '--enable-unsafe-webgpu',
    '--enable-features=Vulkan,AcceleratedVideoDecodeLinuxGL,AcceleratedVideoEncoder,VaapiIgnoreDriverChecks',
    '--use-angle=vulkan',
  ],
})
const page = await browser.newPage({
  viewport: { width: 1366, height: 768 },
  locale: 'en-US',
})
try {
  page.on('pageerror', (error) => console.error(error.message))
  page.on('console', (message) => {
    if (message.type() === 'error') console.error(message.text())
  })
  await page.addInitScript(instrument)
  await page.goto(origin)
  await page.getByRole('button', { name: 'New project' }).first().click()
  await page.waitForURL(/\/editor\//)
  await page.waitForFunction(() => 'trimoEngine' in window)
  await sleep(1500)
  if (trace && !playback) await startTrace(page, 'import-trace.json')
  const importAt = await page.evaluate(() => performance.now())
  await page.locator('input[type=file][multiple]').setInputFiles(clips)
  await page.getByRole('button', { name: 'Add all' }).click()
  await page.waitForFunction(
    (count) =>
      window.trimoEditorStore.state.history.present.clips.length >= count,
    CLIPS,
    { timeout: 60_000, polling: 50 }
  )
  if (inUs || passes > 1)
    await page.evaluate(
      (setup) =>
        window.trimoEdit((project) => ({
          ...project,
          clips: Array.from({ length: setup.passes }, (_, pass) =>
            project.clips.map((clip) => ({
              ...clip,
              id: pass === 0 ? clip.id : crypto.randomUUID(),
              inUs: setup.inUs,
            }))
          ).flat(),
        })),
      { inUs, passes }
    )
  const importedAt = await page.evaluate(() => performance.now())
  await page.evaluate(
    (proxiesAtPlay) => {
      const state = window.trimoImportBench
      state.proxiesAtPlay = proxiesAtPlay
      window.trimoEngine.onFrame((frame) => state.engineFrames.push(frame))
      const subscription = window.trimoPlayback.subscribe(() => {
        if (window.trimoPlayback.state.playing) {
          state.playAt ??= performance.now()
          return
        }
        if (state.playAt === null) return
        state.stopAt = performance.now()
        subscription.unsubscribe()
      })
    },
    await proxiesDone(page)
  )
  if (!idle) await page.getByRole('button', { name: 'Play' }).click()
  const deadline = Date.now() + 300_000
  while ((await proxiesDone(page)) < CLIPS) {
    if (Date.now() > deadline) throw new Error('Proxies never finished')
    // oxlint-disable-next-line eslint/no-await-in-loop -- polls OPFS until every proxy is closed.
    await sleep(250)
  }
  const proxiedAt = await page.evaluate(() => performance.now())
  if (inUs > 0 && passes === 1 && !idle)
    await page.waitForFunction(
      () => window.trimoImportBench.stopAt !== null,
      undefined,
      { timeout: 60_000 }
    )
  if (trace && !playback) await browser.stopTracing()
  const steady = playback ? await playProxies(page) : null
  const result = await page.evaluate(() => window.trimoImportBench)
  const timeOrigin = await page.evaluate(() => performance.timeOrigin)
  const engineFrames = result.engineFrames.map(
    (frame) => frame.submittedAtMs - timeOrigin
  )
  const tasks = result.longTasks.filter((task) => task.start >= importAt)
  const playUntil = Math.min(result.stopAt ?? proxiedAt, proxiedAt)
  const playAt = result.playAt
  const trimmedFrames =
    inUs > 0 && playAt !== null
      ? result.engineFrames.filter(
          (frame) =>
            frame.submittedAtMs - timeOrigin >= playAt &&
            frame.submittedAtMs - timeOrigin <= (result.stopAt ?? proxiedAt) &&
            frame.clipIndex >= 0 &&
            frame.sourceTimeUs !== null
        )
      : []
  const clipsSeen = new Set(
    trimmedFrames.map((frame) => frame.clipIndex % CLIPS)
  ).size
  const framesBeforeInPoint = trimmedFrames.filter(
    (frame) => frame.sourceTimeUs !== null && frame.sourceTimeUs < inUs
  ).length
  console.log(
    JSON.stringify(
      {
        importToTimelineMs: Math.round(importedAt - importAt),
        proxiesMs: Math.round(proxiedAt - importAt),
        proxiesDuringPlayback: result.proxiesDuringPlayback,
        firstProxyDuringPlaybackMs: result.firstProxyDuringPlaybackMs,
        mainThread: {
          first5s: windowed(result.frames, importAt, importAt + 5000),
          untilProxied: windowed(result.frames, importAt, proxiedAt),
        },
        longTasks: {
          count: tasks.length,
          totalMs: Math.round(
            tasks.reduce((total, task) => total + task.duration, 0)
          ),
          maxMs: Math.round(Math.max(0, ...tasks.map((task) => task.duration))),
        },
        preview: {
          first5s: windowed(engineFrames, importedAt, importedAt + 5000),
          untilProxied: windowed(engineFrames, importedAt, proxiedAt),
          ...(playAt !== null && {
            duringPlayback: gapStats(engineFrames, {
              fromMs: playAt,
              toMs: playUntil,
            }),
          }),
        },
        ...(steady && {
          playback: {
            mainThread: windowed(result.frames, steady.fromMs, steady.toMs),
            preview: windowed(engineFrames, steady.fromMs, steady.toMs),
            previewStalls: engineFrames
              .filter((time) => time >= steady.fromMs && time <= steady.toMs)
              .flatMap((time, index, times) => {
                const previous = times[index - 1]
                if (previous === undefined || time - previous <= 100) return []
                return [
                  {
                    atMs: Math.round(previous - steady.playMs),
                    gapMs: Math.round(time - previous),
                  },
                ]
              }),
          },
        }),
        ...(inUs > 0 && { inUs, clipsSeen, framesBeforeInPoint }),
      },
      null,
      2
    )
  )
  if (inUs > 0 && !idle && (framesBeforeInPoint > 0 || clipsSeen !== CLIPS))
    throw new Error(
      'Trimmed playback must show all clips without pre-trim frames'
    )
  if (passes > 1 && result.proxiesDuringPlayback === 0)
    throw new Error('No proxies finished during sustained playback')
} catch (error) {
  await page.screenshot({ path: `${benchDir}/failure.png` })
  throw error
} finally {
  await browser.close()
  await server.close()
}
