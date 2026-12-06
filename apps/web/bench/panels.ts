import { mkdir } from 'node:fs/promises'
import { type Locator, type Page, chromium } from 'playwright'
import { build, preview } from 'vite'

const root = `${import.meta.dir}/..`
const outDir = `${root}/node_modules/.panels-bench/dist`
const fixtures = `${root}/node_modules/.editor-bench/fixtures`
const profiles = `${root}/node_modules/.panels-bench/profiles`
const headed = process.argv.includes('--headed')
const profile = process.argv.includes('--profile')
const trace = process.argv.includes('--trace')
const executablePath = process.env.TRIMO_CHROMIUM_PATH
if (!executablePath)
  throw new Error(
    "Set TRIMO_CHROMIUM_PATH to a system Chrome: Playwright's Chromium can't decode H.264"
  )

const clips = ['testsrc2', 'smptebars', 'rgbtestsrc'].map((source, index) => ({
  name: `clip${index + 1}.mp4`,
  source,
  tone: 220 * (index + 1),
}))

await mkdir(fixtures, { recursive: true })
await mkdir(profiles, { recursive: true })
await Promise.all(
  clips.map(async (clip) => {
    const path = `${fixtures}/${clip.name}`
    if (await Bun.file(path).exists()) return
    await Bun.$`ffmpeg -hide_banner -loglevel error -y -f lavfi -i ${`${clip.source}=s=1920x1080:r=30`} -f lavfi -i ${`sine=frequency=${clip.tone}:sample_rate=48000`} -t 5 -map 0:v -map 1:a -c:v libx264 -threads 2 -preset veryfast -pix_fmt yuv420p -g 60 -bf 2 -c:a aac -b:a 128k -shortest -movflags +faststart ${path}`
  })
)

process.env.VITE_E2E = 'true'
await build({
  root,
  logLevel: 'warn',
  build: { outDir, emptyOutDir: true, minify: !profile, sourcemap: profile },
})
const server = await preview({
  root,
  build: { outDir },
  preview: { port: 0, strictPort: false },
})
const origin = server.resolvedUrls!.local[0]

const instrument = () => {
  const state = { frames: [] as number[], longTasks: [] as number[][] }
  Object.assign(window, { trimoPanels: state })
  new PerformanceObserver((list) =>
    list
      .getEntries()
      .forEach((entry) =>
        state.longTasks.push([entry.startTime, entry.duration])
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
    trimoPanels: { frames: number[]; longTasks: number[][] }
    trimo: {
      editorStore: {
        state: { history: { present: { clips: { id: string }[] } } }
      }
      mediaStore: { state: { proxies: Record<string, unknown> } }
    }
  }
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
const exact = (name: string) => ({ name, exact: true })

const measure = async (page: Page, label: string, act: () => Promise<void>) => {
  const cdp = profile ? await page.context().newCDPSession(page) : null
  if (cdp) {
    await cdp.send('Profiler.enable')
    await cdp.send('Profiler.setSamplingInterval', { interval: 200 })
    await cdp.send('Profiler.start')
  }
  const from = await page.evaluate(() => performance.now())
  await act()
  await sleep(1200)
  const result = await page.evaluate((start) => {
    const state = window.trimoPanels
    const frames = state.frames.filter((time) => time >= start)
    const gaps = frames.slice(1).map((time, index) => time - frames[index])
    return {
      maxFrameMs: Math.round(Math.max(0, ...gaps)),
      framesOver33: gaps.filter((gap) => gap > 33.4).length,
      longTasks: state.longTasks
        .filter(([at]) => at >= start)
        .map(([, duration]) => Math.round(duration)),
    }
  }, from)
  if (cdp) {
    const { profile: cpu } = await cdp.send('Profiler.stop')
    await Bun.write(
      `${profiles}/${label.replaceAll(/\W+/g, '-')}.cpuprofile`,
      JSON.stringify(cpu)
    )
    await cdp.detach()
  }
  return { label, ...result }
}

const press = (target: Locator) => async () => {
  await target.click()
}

const browser = await chromium.launch({
  executablePath,
  headless: !headed,
  args: [
    '--enable-unsafe-webgpu',
    '--enable-features=AcceleratedVideoDecodeLinuxGL,AcceleratedVideoEncoder,VaapiIgnoreDriverChecks',
    '--use-gl=angle',
    '--use-angle=gl',
  ],
})
const page = await browser.newPage({
  viewport: { width: 1366, height: 768 },
  locale: 'es-CO',
})
try {
  page.on('pageerror', (error) => console.error(error.message))
  await page.addInitScript(instrument)
  await page.goto(origin)
  await page.getByRole('button', exact('Nuevo proyecto')).first().click()
  await page.waitForURL(/\/editor\//)
  await page
    .locator('input[type=file][multiple]')
    .setInputFiles(clips.map((clip) => `${fixtures}/${clip.name}`))
  await page.waitForFunction(
    async () => {
      const storage = await navigator.storage.getDirectory()
      const proxies = await storage
        .getDirectoryHandle('proxies')
        .catch(() => null)
      if (!proxies) return false
      const names: string[] = []
      for await (const name of proxies.keys()) names.push(name)
      return names.length >= 3
    },
    null,
    { timeout: 60_000, polling: 250 }
  )
  await page.waitForFunction(
    () => Object.keys(window.trimo.mediaStore.state.proxies).length >= 3,
    null,
    { timeout: 60_000, polling: 250 }
  )
  await sleep(3000)
  const throttle = Number(process.env.THROTTLE ?? 1)
  if (throttle > 1)
    await (
      await page.context().newCDPSession(page)
    ).send('Emulation.setCPUThrottlingRate', { rate: throttle })

  const tools = page.getByRole('region', exact('Herramientas'))
  const tool = (name: string) => tools.getByRole('button', exact(name))
  const timeline = (await page
    .locator('canvas[aria-label="Línea de tiempo"]')
    .boundingBox())!
  const selectClip = async () => {
    await page.mouse.click(timeline.x + 40, timeline.y + 68)
    await sleep(300)
  }
  if (trace)
    await browser.startTracing(page, {
      path: `${profiles}/trace.json`,
      categories: [
        'devtools.timeline',
        'disabled-by-default-devtools.timeline',
      ],
    })
  const results = []
  const runs = Number(process.env.RUNS ?? 2)
  for (let run = 0; run < runs; run++) {
    for (const name of ['Filtros', 'Transición', 'Velocidad', 'Transformar']) {
      await selectClip()
      await tool(name).waitFor()
      results.push(await measure(page, `${name} ${run}`, press(tool(name))))
      await page.keyboard.press('Escape')
      await page.keyboard.press('Escape')
      await sleep(400)
    }
    results.push(
      await measure(
        page,
        `Exportar ${run}`,
        press(page.getByRole('button', exact('Exportar')))
      )
    )
    await page.keyboard.press('Escape')
    await sleep(600)
    await page.keyboard.press('Escape')
    await page.keyboard.press('Escape')
    await tool('Texto').waitFor()
    results.push(await measure(page, `Texto ${run}`, press(tool('Texto'))))
    results.push(
      await measure(page, `Agregar texto ${run}`, press(tool('Agregar texto')))
    )
    await page.keyboard.press('Control+Enter')
    await page.keyboard.press('Escape')
    await page.keyboard.press('Escape')
    await page.keyboard.press('Escape')
    await sleep(600)
  }
  if (trace) await browser.stopTracing()
  console.table(results)
} catch (error) {
  await page.screenshot({
    path: `${root}/node_modules/.panels-bench/failure.png`,
  })
  throw error
} finally {
  await browser.close()
  await server.close()
}
