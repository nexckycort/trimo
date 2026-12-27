import { type Page, chromium } from 'playwright'
import { build, preview } from 'vite'
import { STATS_CHANNEL } from '../src/editor/timeline/stats'
import { executablePath } from './chrome'
import { benchClips, waitForProxies, fixtures } from './fixtures'
import { instrument } from './instrument'

const root = `${import.meta.dir}/..`
const outDir = `${root}/node_modules/.editor-bench/dist`
const GESTURES = 12
const headed = process.argv.includes('--headed')

const clips = await benchClips()
const tone = `${fixtures}/tone.m4a`

if (!(await Bun.file(tone).exists()))
  await Bun.$`ffmpeg -hide_banner -loglevel error -y -f lavfi -i ${'sine=frequency=330:sample_rate=48000'} -af ${'volume=6*abs(sin(t*2)):eval=frame'} -t 8 -c:a aac -b:a 128k ${tone}`
process.env.VITE_EDITOR_BENCH = 'true'
await build({ root, logLevel: 'warn', build: { outDir, emptyOutDir: true } })
const server = await preview({
  root,
  build: { outDir },
  preview: { port: 0, strictPort: false },
})
const origin = server.resolvedUrls!.local[0]

type Frame = {
  requestId: number
  timeUs: number
  sourceTimeUs: number | null
  submittedAtMs: number
}

declare global {
  interface Window {
    trimoEngine: {
      onFrame: (listener: (frame: Frame) => void) => () => void
    }
    trimoAudio?: AudioContext
    trimoEditorStore: {
      state: {
        history: { present: { clips: unknown[]; audioClips: unknown[] } }
      }
    }
    trimoFrames: Frame[]
  }
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

const now = (page: Page) =>
  page.evaluate(() => performance.timeOrigin + performance.now())

const firstDrawAt = (page: Page) =>
  page.evaluate(
    (channelName) =>
      new Promise<number>((resolve) => {
        const channel = new BroadcastChannel(channelName)
        setTimeout(() => resolve(0), 200)
        channel.addEventListener('message', (event) => {
          channel.close()
          resolve(Number(Reflect.get(Object(event.data), 'firstDrawAt')))
        })
        // oxlint-disable-next-line unicorn/require-post-message-target-origin -- a BroadcastChannel has no target origin
        channel.postMessage('read')
      }),
    STATS_CHANNEL
  )

const waitForTimeline = async (page: Page) => {
  await page
    .locator('section[aria-label="Timeline"] canvas[aria-label="Timeline"]')
    .waitFor()
  const deadline = Date.now() + 5000
  while (Date.now() < deadline) {
    const at = await firstDrawAt(page)
    if (at > 0) return at
    await sleep(20)
  }
  throw new Error('The timeline never drew')
}

const clipCount = (page: Page) =>
  page.evaluate(
    () => window.trimoEditorStore.state.history.present.clips.length
  )

const recordFrames = (page: Page) =>
  page.evaluate(() => {
    const editor = window
    editor.trimoFrames = []
    editor.trimoEngine.onFrame((frame) => editor.trimoFrames.push(frame))
  })

const takeFrames = (page: Page) =>
  page.evaluate(() => {
    const editor = window
    return editor.trimoFrames.splice(0)
  })

const bench = () =>
  page.evaluate(() => {
    const state = window.trimoBench
    return { commits: state.commits, longTasks: [...state.longTasks] }
  })

const median = (values: number[]) =>
  [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)] ?? 0

const timecode = (page: Page) =>
  page.locator('output[aria-label="Playhead position"]').textContent()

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
  locale: 'en-US',
})
try {
  page.on('pageerror', (error) => console.error(error.message))
  page.on('console', (message) => {
    if (message.type() === 'error') console.error(message.text())
  })
  await page.addInitScript(instrument, 'editor')
  await page.goto(origin)
  await page.getByRole('button', { name: 'New project' }).first().click()
  await page.waitForURL(/\/editor\//)
  await page
    .locator('input[type=file][multiple]')
    .setInputFiles([...clips, tone])
  await page.getByRole('button', { name: 'Add all' }).click()
  await waitForProxies(page)
  await sleep(2500)
  const projectUrl = page.url()

  await page.getByRole('link', { name: 'Back to my videos' }).click()
  await page.locator('a[href^="/editor/"]').first().waitFor()
  await sleep(500)
  const clickAt = await now(page)
  await page.locator('a[href^="/editor/"]').first().click()
  const openMs = (await waitForTimeline(page)) - clickAt
  await page.waitForFunction(
    () => 'trimoEngine' in window && 'trimoAudio' in window
  )
  await sleep(1500)
  const timelineBox = (await page
    .locator('section[aria-label="Timeline"] canvas[aria-label="Timeline"]')
    .boundingBox())!
  const playButton = page.getByRole('button', { name: 'Play' })

  await recordFrames(page)
  const playAt = await now(page)
  await playButton.click()
  const playDeadline = Date.now() + 3000
  const moving: Frame[] = []
  while (Date.now() < playDeadline && moving.length === 0) {
    await sleep(10)
    moving.push(
      ...(await takeFrames(page)).filter((frame) => frame.timeUs > 20_000)
    )
  }
  const playMs = (moving[0]?.submittedAtMs ?? Number.NaN) - playAt
  await sleep(300)
  const audioState = await page.evaluate(() => window.trimoAudio?.state)
  const beforePlayback = await bench()
  await sleep(3000)
  const afterPlayback = await bench()
  const playheadDuring = await timecode(page)
  await page.keyboard.press('Space')
  await sleep(400)
  await takeFrames(page)

  await page.keyboard.press('l')
  await sleep(1000)
  await page.keyboard.press('k')
  await sleep(300)
  const afterL = await timecode(page)
  await page.keyboard.press('j')
  await page.keyboard.press('j')
  await sleep(500)
  await page.keyboard.press('k')
  await sleep(300)
  const afterJ = await timecode(page)
  await takeFrames(page)

  const rulerY = timelineBox.y + 14
  const x = (fraction: number) => timelineBox.x + timelineBox.width * fraction
  const scrub = async (from: number, to: number) => {
    await page.mouse.move(x(from), rulerY)
    await page.mouse.down()
    for (let step = 0; step < 40; step++) {
      await page.mouse.move(
        x(from + 0.3 * Math.sin((step / 40) * Math.PI)),
        rulerY
      )
      await sleep(16)
    }
    await page.mouse.move(x(to), rulerY)
    await page.mouse.up()
    await sleep(600)
    const [frames, lastMove] = await Promise.all([
      takeFrames(page),
      page.evaluate(() => window.trimoBench.lastMove),
    ])
    const lastRequest = Math.max(...frames.map((frame) => frame.requestId))
    const settled = frames.find((frame) => frame.requestId === lastRequest)
    return (settled?.submittedAtMs ?? Number.NaN) - lastMove
  }
  const settles: number[] = []
  for (let gesture = 0; gesture < GESTURES; gesture++)
    settles.push(
      await scrub(0.1 + (gesture % 6) * 0.04, 0.04 + (gesture % 11) * 0.05)
    )
  const settleAtEnd = await scrub(0.2, 0.9)

  const beforeSplit = await clipCount(page)
  await page.mouse.click(timelineBox.x + timelineBox.width * 0.3, rulerY)
  await page.keyboard.press('s')
  await sleep(300)
  const afterSplit = await clipCount(page)
  await page.keyboard.press('Control+z')
  await sleep(300)
  const afterUndo = await clipCount(page)

  await page.keyboard.press('End')
  await sleep(800)
  const playOnSeek = page.evaluate(
    () =>
      new Promise<string>((resolve) => {
        const output = document.querySelector(
          'output[aria-label="Playhead position"]'
        )!
        const watching = new MutationObserver(() => {
          watching.disconnect()
          const seekedTo = output.textContent ?? ''
          document.dispatchEvent(
            new KeyboardEvent('keydown', { key: ' ', bubbles: true })
          )
          resolve(seekedTo)
        })
        watching.observe(output, { childList: true, characterData: true })
      })
  )
  await page.mouse.click(x(0.2), rulerY)
  const seekedTo = await playOnSeek
  await sleep(1000)
  const playedFrom = await timecode(page)
  await page.keyboard.press('Space')
  await sleep(300)

  await page.mouse.click(timelineBox.x + timelineBox.width * 0.62, rulerY)
  await sleep(1500)
  const playheadBefore = await timecode(page)
  const reloadAt = await now(page)
  await page.reload()
  const reloadMs = (await waitForTimeline(page)) - reloadAt
  await sleep(800)
  const playheadAfter = await timecode(page)
  await page.screenshot({
    path: `${root}/node_modules/.editor-bench/editor.png`,
  })

  console.log(
    JSON.stringify(
      {
        projectUrl,
        openProjectMs: Math.round(openMs),
        reloadToTimelineMs: Math.round(reloadMs),
        playAfterClickMs: Math.round(playMs),
        audioContext: audioState,
        playback: {
          reactCommits: afterPlayback.commits - beforePlayback.commits,
          longTasks:
            afterPlayback.longTasks.length - beforePlayback.longTasks.length,
          playheadAfter3s: playheadDuring,
        },
        scrubSettleMs: {
          samples: settles.map(Math.round),
          p50: Math.round(median(settles)),
          max: Math.round(Math.max(...settles)),
          pastTheEnd: Math.round(settleAtEnd),
        },
        shuttle: { afterL, afterJ },
        clips: { beforeSplit, afterSplit, afterUndo },
        playAfterBackwardSeek: { seekedTo, after1s: playedFrom },
        audioClips: await page.evaluate(
          () => window.trimoEditorStore.state.history.present.audioClips.length
        ),
        session: { playheadBefore, playheadAfter },
      },
      null,
      2
    )
  )
} catch (error) {
  await page.screenshot({
    path: `${root}/node_modules/.editor-bench/failure.png`,
  })
  throw error
} finally {
  await browser.close()
  await server.close()
}
