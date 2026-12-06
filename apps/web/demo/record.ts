import { mkdir } from 'node:fs/promises'
import { themes } from '@trimo/theme'
import { chromium } from 'playwright'
import { serve } from '../e2e/support/server'
import { height, output, root, throttle, width, work } from './config'
import { editTake } from './edit'
import { trackMetrics } from './metrics'
import { installProbe } from './probe'
import { sources } from './stock'

const display = process.env.TRIMO_DEMO_DISPLAY
if (!display)
  throw new Error('Set TRIMO_DEMO_DISPLAY to a dedicated 1920×1080 X11 display')
if (
  !(await Promise.all(sources.map((file) => Bun.file(file).exists()))).every(
    Boolean
  )
)
  throw new Error('Run bun demo/stock.ts first')

await mkdir(work, { recursive: true })
const dist = `${work}/dist`
if (process.argv.includes('--build')) {
  await Bun.$`bun run build --outDir ${dist} --emptyOutDir --logLevel warn`
    .cwd(root)
    .env({ ...process.env, VITE_E2E: 'true' })
}
await Bun.write(
  `${dist}/demo-ready.html`,
  `<!doctype html><title>Trimo · Demo</title><body style="background:${themes.dark.background}"></body>`
)
await Bun.write(
  `${dist}/demo-gpu.js`,
  `
  self.onmessage = async () => {
    const adapter = await navigator.gpu?.requestAdapter();
    const context = new OffscreenCanvas(16, 16).getContext('webgpu');
    self.postMessage({
      vendor: adapter?.info.vendor,
      architecture: adapter?.info.architecture,
      fallback: adapter?.info.isFallbackAdapter,
      isolated: crossOriginIsolated,
      context: Boolean(context),
    });
  };
`
)
const server = await serve(dist)
const browser = await chromium
  .launch({
    executablePath: process.env.TRIMO_CHROME ?? '/usr/bin/google-chrome-stable',
    headless: false,
    env: { ...process.env, DISPLAY: display },
    args: [
      '--ozone-platform=x11',
      '--kiosk',
      '--enable-unsafe-webgpu',
      `--enable-features=${process.env.TRIMO_DEMO_CHROME_FEATURES ?? 'Vulkan'}`,
      ...(process.env.TRIMO_DEMO_ACCELERATED_2D === '1'
        ? []
        : ['--disable-accelerated-2d-canvas']),
      `--use-angle=${process.env.TRIMO_DEMO_ANGLE ?? 'vulkan'}`,
    ],
  })
  .catch(async (error: unknown) => {
    await server.stop(true)
    throw error
  })

const session = await browser.newBrowserCDPSession()
const context = await browser.newContext({
  locale: 'es-CO',
  colorScheme: 'dark',
  viewport: null,
  acceptDownloads: true,
})
const page = await context.newPage()
page.setDefaultTimeout(12_000)
const tab = await context.newCDPSession(page)
const events: { label: string; epochMs: number }[] = []
const errors: string[] = []
page.on('pageerror', (error) => errors.push(error.message))
page.on('console', (message) => {
  if (message.type() === 'error' || message.type() === 'warning')
    errors.push(message.text())
})
const mark = async (label: string) => {
  const epochMs = await page.evaluate(
    () => performance.timeOrigin + performance.now()
  )
  events.push({ label, epochMs })
  console.log(label)
  if (process.env.TRIMO_DEMO_DIAGNOSTICS && label === 'scrub') {
    await page.screenshot({ path: `${work}/preview-check.png` })
  }
}

const log = `${work}/capture.log`
const report: {
  take?: Awaited<ReturnType<typeof editTake>>
  hardware?: unknown
  captureStartEpochMs?: number
  failure?: string
} = {}
let stopCapture = () => Promise.resolve()
let metrics: ReturnType<typeof trackMetrics> | undefined
try {
  await page.goto(new URL('/demo-ready.html', server.url).href)
  await page.bringToFront()
  const targetWindow = await tab.send('Browser.getWindowForTarget')
  if (targetWindow.bounds.windowState !== 'fullscreen') {
    await tab.send('Browser.setWindowBounds', {
      windowId: targetWindow.windowId,
      bounds: { windowState: 'fullscreen' },
    })
  }
  await page.waitForFunction(
    ([x, y]) => innerWidth === x && innerHeight === y,
    [width, height]
  )
  const adapter = await page.evaluate(() => {
    const worker = new Worker('/demo-gpu.js', { type: 'module' })
    return new Promise<{
      vendor?: string
      fallback?: boolean
      isolated: boolean
      context: boolean
    }>((resolve, reject) => {
      const timeout = window.setTimeout(() => {
        worker.terminate()
        reject(new Error('The WebGPU worker probe timed out'))
      }, 5000)
      worker.addEventListener(
        'message',
        ({ data }) => {
          window.clearTimeout(timeout)
          worker.terminate()
          resolve(data)
        },
        { once: true }
      )
      worker.postMessage(null, [])
    })
  })
  if (
    !adapter.vendor ||
    !adapter.isolated ||
    !adapter.context ||
    adapter.fallback
  )
    throw new Error(
      `Hardware WebGPU worker and COOP/COEP required: ${JSON.stringify(adapter)}`
    )
  const info = await session.send('SystemInfo.getInfo')
  report.hardware = {
    ...adapter,
    devices: info.gpu.devices,
    features: info.gpu.featureStatus,
    codecDecoders: info.gpu.videoDecoding,
    codecEncoders: info.gpu.videoEncoding,
    featureFlags: process.env.TRIMO_DEMO_CHROME_FEATURES ?? 'Vulkan',
    chrome: browser.version(),
    accelerated2dRequested: process.env.TRIMO_DEMO_ACCELERATED_2D === '1',
  }
  console.log('Hardware WebGPU', adapter)
  await tab.send('Network.enable')
  await tab.send('Network.setCacheDisabled', { cacheDisabled: true })
  await tab.send('Emulation.setCPUThrottlingRate', { rate: throttle })
  await page.addInitScript(installProbe, themes.dark)
  if (process.env.TRIMO_DEMO_DIAGNOSTICS) {
    await page.addInitScript(() => {
      class ObservedWorker extends Worker {
        constructor(url: string | URL, options?: WorkerOptions) {
          super(url, options)
          this.addEventListener('error', (e) =>
            console.error(String(url), e.message)
          )
          this.addEventListener('message', ({ data }) => {
            if (['error', 'failed', 'problem'].includes(data?.type))
              console.error(String(url), JSON.stringify(data))
          })
        }
      }
      window.Worker = ObservedWorker
    })
  }
  const x11 = { ...process.env, DISPLAY: display }
  const clients = await Bun.$`xprop -root _NET_CLIENT_LIST`.env(x11).text()
  const windows = await Promise.all(
    [...clients.matchAll(/0x[\da-f]+/g)].map(async ([id]) => ({
      id,
      title: await Bun.$`xprop -id ${id} WM_NAME`.env(x11).text(),
    }))
  )
  const windowId = windows.find((candidate) =>
    candidate.title.includes('Trimo · Demo')
  )?.id
  if (!windowId)
    throw new Error(
      'The fullscreen Chrome window has no X11 ID. Use a dedicated display with a window manager.'
    )
  const capture = Bun.spawn(
    [
      'ffmpeg',
      '-nostdin',
      '-y',
      '-nostats',
      '-f',
      'x11grab',
      '-window_id',
      String(Number(windowId)),
      '-framerate',
      '60',
      '-video_size',
      `${width}x${height}`,
      '-draw_mouse',
      '0',
      '-i',
      display,
      '-an',
      '-c:v',
      'libx264',
      '-preset',
      'ultrafast',
      '-threads',
      '3',
      '-crf',
      '16',
      '-pix_fmt',
      'yuv420p',
      '-r',
      '60',
      '-fps_mode',
      'cfr',
      `${work}/capture.mkv`,
    ],
    { stdout: 'ignore', stderr: Bun.file(log) }
  )
  stopCapture = async () => {
    if (capture.exitCode === null) capture.kill('SIGINT')
    await capture.exited
  }
  await Bun.sleep(800)
  if (capture.exitCode !== null) throw new Error(await Bun.file(log).text())
  events.push({ label: 'open', epochMs: Date.now() })
  await page.goto(server.url.href)
  await page.waitForFunction(
    () => typeof window.trimoDemo?.readyMs === 'number',
    undefined,
    { polling: 100 }
  )
  const appGpu = await page.evaluate(async () => {
    const current = await navigator.gpu?.requestAdapter()
    return current && !current.info.isFallbackAdapter
  })
  if (!appGpu) throw new Error('The app document lost its hardware adapter')
  metrics = trackMetrics(page, session)
  await Bun.sleep(1700)
  report.take = await editTake(page, mark)
} catch (error) {
  report.failure = String(error)
  await page.screenshot({ path: `${work}/failure.png` }).catch(() => undefined)
  await Bun.write(`${work}/failure.html`, await page.content().catch(() => ''))
  throw error
} finally {
  await stopCapture()
  const captureLog = await Bun.file(log)
    .text()
    .catch(() => '')
  const captureStart = /start: (\d+\.\d+)/.exec(captureLog)
  if (captureStart) report.captureStartEpochMs = Number(captureStart[1]) * 1000
  await metrics?.stop()
  await browser.close()
  await server.stop(true)
  await Bun.write(
    `${output}/metrics.json`,
    JSON.stringify(
      {
        ...report,
        throttle,
        width,
        height,
        events,
        errors,
        logicalCpuCount: metrics?.cores,
        sampleIntervalMs: metrics?.intervalMs,
        sampleErrors: metrics?.errors,
        samples: metrics?.data,
      },
      null,
      2
    )
  )
}
