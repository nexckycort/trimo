import { chromium, type Page } from 'playwright'
import { createServer } from 'vite'

const root = `${import.meta.dir}/..`
const fixture = `${root}/../mobile-e2e/fixtures/media/trimo-e2e-a.mp4`

const server = await createServer({
  root,
  logLevel: 'warn',
  server: { port: 0, strictPort: false },
})
await server.listen()
const browser = await chromium.launch({ channel: 'chrome', headless: true })

const clips = (page: Page) =>
  page.evaluate(async () => {
    const { editorStore } = await import('/src/editor/editor-store.ts')
    const project = editorStore.state.history.present
    return project.clips.map((clip) => ({
      kind: project.assets[clip.assetId]?.kind,
      speed: clip.speed,
      durationUs: clip.outUs - clip.inUs,
    }))
  })

const history = (page: Page) =>
  page.evaluate(async () => {
    const { editorStore } = await import('/src/editor/editor-store.ts')
    return {
      steps: editorStore.state.history.past.length,
      drafting: editorStore.state.draft !== null,
    }
  })

const movePlayhead = (page: Page, timeUs: number) =>
  page.evaluate(async (us) => {
    const [{ transport }, { writePlayheadUs }] = await Promise.all([
      import('/src/editor/transport.ts'),
      import('/src/editor/timeline/playhead.ts'),
    ])
    writePlayheadUs(transport.playhead, us)
  }, timeUs)

const expectClips = async (
  page: Page,
  check: (list: Awaited<ReturnType<typeof clips>>) => boolean,
  what: string
) => {
  const deadline = Date.now() + 10_000
  while (Date.now() < deadline) {
    const list = await clips(page)
    if (check(list)) return console.log(`ok: ${what}`)
    await page.waitForTimeout(100)
  }
  throw new Error(`${what}: ${JSON.stringify(await clips(page))}`)
}

try {
  const page = await browser.newPage({
    locale: 'en-US',
    viewport: { width: 1366, height: 768 },
  })
  page.on('pageerror', (error) => console.error(error))
  await page.goto(server.resolvedUrls!.local[0])
  await page.getByRole('button', { name: 'New project' }).click()
  await page.waitForURL(/\/editor\//)
  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: 'Add media' }).click()
  await (await chooser).setFiles(fixture)
  await expectClips(page, (list) => list.length === 1, 'imported one clip')

  const tools = page.getByRole('region', { name: 'Tools' })
  await tools.getByRole('button', { name: 'Edit' }).click()
  await tools.getByRole('button', { name: 'Speed' }).click()
  const inspector = page.getByRole('complementary', { name: 'Inspector' })
  await inspector.getByRole('radio', { name: '2×' }).click()
  await expectClips(page, (list) => list[0]?.speed === 2, 'Speed 2×')

  await page.keyboard.press('Control+z')
  await expectClips(page, (list) => list[0]?.speed === 1, 'undo')

  await movePlayhead(page, 1_000_000)
  await page.keyboard.press('s')
  await expectClips(
    page,
    (list) => list.length === 2 && list[0]?.durationUs === 1_000_000,
    'Split via S'
  )

  const thumb = inspector.getByRole('slider', { name: 'Speed' })
  const box = (await thumb.boundingBox())!
  const before = await history(page)
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.down()
  await page.mouse.move(box.x + 60, box.y + box.height / 2, { steps: 6 })
  const dragging = await history(page)
  await page.mouse.up()
  const after = await history(page)
  if (!dragging.drafting || dragging.steps !== before.steps)
    throw new Error(`slider drag added history: ${JSON.stringify(dragging)}`)
  if (after.drafting || after.steps !== before.steps + 1)
    throw new Error(`slider release: ${JSON.stringify(after)}`)
  console.log('ok: slider previews live and commits once on release')
  await movePlayhead(page, 2_000_000)
  await page.keyboard.press('f')
  await expectClips(
    page,
    (list) => list.some((clip) => clip.kind === 'image'),
    'Freeze frame via F'
  )
  const screenshot = process.env.TOOLS_SCREENSHOT
  if (screenshot) await page.screenshot({ path: screenshot })
} finally {
  await browser.close()
  await server.close()
}
