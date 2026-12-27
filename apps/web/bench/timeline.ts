import { type Page, chromium } from 'playwright'
import { build, preview } from 'vite'
import { STATS_CHANNEL, summarizeFrames } from '../src/editor/timeline/stats'
import { instrument } from './instrument'

const root = `${import.meta.dir}/..`
const outDir = `${root}/node_modules/.timeline-bench`
const SCENARIO_MS = 10_000
const MOVE_MS = 16
const headed = process.argv.includes('--headed')
const executablePath = process.env.TRIMO_CHROMIUM_PATH
const screenshot = process.argv.find((arg) => arg.startsWith('--screenshot='))
const throttle = Number(
  process.argv.find((arg) => arg.startsWith('--cpu='))?.slice(6) ?? 1
)

process.env.VITE_TIMELINE_DEMO = 'true'
await build({ root, logLevel: 'warn', build: { outDir, emptyOutDir: true } })
const server = await preview({
  root,
  build: { outDir },
  preview: { port: 0, strictPort: false },
})

const readMain = (page: Page) =>
  page.evaluate(() => {
    const state = window.trimoBench
    return {
      commits: state.commits,
      longTasks: [...state.longTasks],
      frames: [...state.frames],
    }
  })

const workerStats = (page: Page, message: 'reset' | 'read') =>
  page.evaluate(
    (input) =>
      new Promise<unknown>((resolve) => {
        const channel = new BroadcastChannel(input.channel)
        if (input.message === 'reset') {
          // oxlint-disable-next-line unicorn/require-post-message-target-origin -- a BroadcastChannel has no target origin
          channel.postMessage('reset')
          channel.close()
          resolve(null)
          return
        }
        channel.addEventListener('message', (event) => {
          channel.close()
          resolve(event.data)
        })
        // oxlint-disable-next-line unicorn/require-post-message-target-origin -- a BroadcastChannel has no target origin
        channel.postMessage('read')
      }),
    { channel: STATS_CHANNEL, message }
  )

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

const repeat = async (step: (elapsedMs: number) => Promise<void>) => {
  const startMs = performance.now()
  while (performance.now() - startMs < SCENARIO_MS) {
    const stepMs = performance.now()
    await step(stepMs - startMs)
    await sleep(Math.max(0, MOVE_MS - (performance.now() - stepMs)))
  }
}

const measure = async (
  page: Page,
  name: string,
  scenario: () => Promise<void>,
  prepare: () => Promise<void> = async () => {}
) => {
  await prepare()
  const [, before] = await Promise.all([
    workerStats(page, 'reset'),
    readMain(page),
  ])
  await scenario()
  const [after, worker] = await Promise.all([
    readMain(page),
    workerStats(page, 'read'),
  ])
  const stats = summarizeFrames(after.frames.slice(before.frames.length), [])
  return {
    name,
    reactCommits: after.commits - before.commits,
    longTasks: after.longTasks.length - before.longTasks.length,
    longestTaskMs: Math.max(
      0,
      ...after.longTasks.slice(before.longTasks.length)
    ),
    mainThread: {
      frames: stats.frames,
      droppedFrames: stats.droppedFrames,
      longestGapMs: stats.longestGapMs,
    },
    renderWorker: worker,
  }
}

const browser = await chromium.launch({
  executablePath,
  headless: !headed,
  args: ['--enable-unsafe-webgpu', '--enable-unsafe-swiftshader'],
})
try {
  const page = await browser.newPage({
    viewport: { width: 1366, height: 768 },
    locale: 'en-US',
  })
  page.on('pageerror', (error) => console.error(error.message))
  page.on('console', (message) => {
    if (message.type() === 'error') console.error(message.text())
  })
  if (throttle > 1) {
    const session = await page.context().newCDPSession(page)
    await session.send('Emulation.setCPUThrottlingRate', { rate: throttle })
  }
  await page.addInitScript(instrument, 'timeline')
  await page.goto(server.resolvedUrls!.local[0])
  await page.getByRole('button', { name: 'New project' }).first().click()
  await page.waitForURL(/\/editor\//)
  const canvas = page.locator(
    'section[aria-label="Timeline"] canvas[aria-label="Timeline"]'
  )
  await canvas.waitFor()
  await sleep(1500)
  const box = (await canvas.boundingBox())!
  if (screenshot) await page.screenshot({ path: screenshot.slice(13) })
  const rulerY = box.y + 14
  const trackY = box.y + 68
  const across = (elapsedMs: number) =>
    box.x + box.width * (0.5 + 0.4 * Math.sin((elapsedMs / 2000) * Math.PI))

  const results = [
    await measure(page, 'scrub drag on the ruler', async () => {
      await page.mouse.move(box.x + box.width / 2, rulerY)
      await page.mouse.down()
      await repeat((elapsedMs) => page.mouse.move(across(elapsedMs), rulerY))
      await page.mouse.up()
    }),
    await measure(
      page,
      'clip reorder drag with edge scrolling',
      async () => {
        await repeat((elapsedMs) =>
          page.mouse.move(
            box.x +
              box.width * (0.5 + 0.49 * Math.sin((elapsedMs / 2500) * Math.PI)),
            trackY
          )
        )
        await page.keyboard.press('Escape')
        await page.mouse.up()
      },
      async () => {
        await page.mouse.move(box.x + box.width / 2, trackY)
        await page.mouse.down()
        await page.mouse.move(box.x + box.width / 2 + 6, trackY)
        await sleep(300)
      }
    ),
    await measure(page, 'ctrl+wheel zoom', async () => {
      await page.mouse.move(box.x + box.width / 2, trackY)
      await page.keyboard.down('Control')
      await repeat((elapsedMs) =>
        page.mouse.wheel(
          0,
          Math.sin((elapsedMs / 1000) * Math.PI) > 0 ? -20 : 20
        )
      )
      await page.keyboard.up('Control')
    }),
    await measure(page, 'trackpad horizontal scroll', async () => {
      await page.mouse.move(box.x + box.width / 2, trackY)
      await repeat((elapsedMs) =>
        page.mouse.wheel(
          Math.sin((elapsedMs / 1500) * Math.PI) > 0 ? 30 : -30,
          0
        )
      )
    }),
  ]
  console.log(
    JSON.stringify(
      { chromium: browser.version(), cpuThrottle: throttle, results },
      null,
      2
    )
  )
} finally {
  await browser.close()
  await server.close()
}
