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
      assetId: clip.assetId,
      inUs: clip.inUs,
      volume: clip.volume,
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
  const thumb = inspector.getByRole('slider', { name: 'Speed' })
  await inspector.getByRole('radio', { name: '2×' }).click()
  await expectClips(page, (list) => list[0]?.speed === 2, 'Speed 2×')

  await page.keyboard.press('Control+z')
  await expectClips(page, (list) => list[0]?.speed === 1, 'undo')

  await thumb.press('Home')
  await expectClips(
    page,
    (list) => list[0]?.speed === 0.1,
    'keyboard commits minimum speed'
  )
  if ((await history(page)).drafting) throw new Error('keyboard left a draft')
  await page.keyboard.press('Escape')
  await tools.getByRole('button', { name: 'Speed' }).click()
  if ((await thumb.getAttribute('aria-valuetext')) !== '0.1×')
    throw new Error('reopening the panel did not show the saved speed')
  await page.keyboard.press('Control+z')
  await expectClips(page, (list) => list[0]?.speed === 1, 'undid keyboard edit')

  await movePlayhead(page, 1_000_000)
  await page.keyboard.press('s')
  await expectClips(
    page,
    (list) => list.length === 2 && list[0]?.durationUs === 1_000_000,
    'Split via S'
  )

  const box = (await thumb.boundingBox())!
  const before = await history(page)
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.down()
  await page.mouse.move(box.x + 60, box.y + box.height / 2, { steps: 6 })
  const dragging = await history(page)
  await page.waitForTimeout(500)
  const savedSpeed = await page.evaluate(async () => {
    const { editorStore } = await import('/src/editor/editor-store.ts')
    const { loadProject } = await import('/src/projects/project-storage.ts')
    const saved = await loadProject(editorStore.state.history.present.id)
    return saved._tag === 'Ok' ? saved.project.clips[0]?.speed : undefined
  })
  if (savedSpeed !== 1) throw new Error('slider persisted its draft')
  await page.mouse.move(box.x + 60, box.y - 50)
  await page.mouse.up()
  const after = await history(page)
  if (!dragging.drafting || dragging.steps !== before.steps)
    throw new Error(`slider drag added history: ${JSON.stringify(dragging)}`)
  if (after.drafting || after.steps !== before.steps + 1)
    throw new Error(`slider release: ${JSON.stringify(after)}`)
  console.log('ok: slider previews live and commits once on release outside')

  const nextBox = (await thumb.boundingBox())!
  await page.mouse.move(
    nextBox.x + nextBox.width / 2,
    nextBox.y + nextBox.height / 2
  )
  await page.mouse.down()
  await page.mouse.move(nextBox.x - 60, nextBox.y + nextBox.height / 2, {
    steps: 6,
  })
  if (!(await history(page)).drafting)
    throw new Error('missing draft before Escape')
  await page.keyboard.press('Escape')
  await page.mouse.up()
  const escaped = await history(page)
  if (
    escaped.drafting ||
    escaped.steps !== after.steps ||
    (await thumb.count())
  )
    throw new Error('Escape did not discard the draft and close the panel')
  console.log('ok: Escape cancels the drag and closes the Inspector')

  await page.evaluate(() => {
    const input = document.createElement('input')
    document.body.append(input)
    input.focus()
  })
  await page.keyboard.press('Delete')
  await page.evaluate(() => {
    document.activeElement?.remove()
    const dialog = document.createElement('dialog')
    document.body.append(dialog)
    dialog.show()
  })
  await page.keyboard.press('Delete')
  if ((await history(page)).steps !== escaped.steps)
    throw new Error('Delete reached the editor from an input or open dialog')
  await page.evaluate(() => document.querySelector('dialog')?.remove())
  console.log('ok: inputs and dialogs suppress editor shortcuts')

  await movePlayhead(page, 2_000_000)
  await page.keyboard.press('f')
  await expectClips(
    page,
    (list) => list.some((clip) => clip.kind === 'image'),
    'Freeze frame via F'
  )
  const beforeDuplicate = (await clips(page)).length
  await page.keyboard.press('d')
  await expectClips(
    page,
    (list) => list.length === beforeDuplicate + 1,
    'Duplicate via D'
  )

  const beforeReplace = (await clips(page))[0]
  if (!beforeReplace) throw new Error('missing selected clip')
  const playbackUs = Math.round(beforeReplace.durationUs / beforeReplace.speed)
  const replacement = page.waitForEvent('filechooser')
  await tools.getByRole('button', { name: 'Replace' }).click()
  await (await replacement).setFiles(fixture)
  await expectClips(
    page,
    (list) =>
      list[0] !== undefined &&
      list[0].assetId !== beforeReplace.assetId &&
      list[0].inUs === 0 &&
      Math.round(list[0].durationUs / list[0].speed) === playbackUs,
    'Replace through the picker'
  )
  await tools.getByRole('button', { name: 'Volume' }).click()
  await inspector.getByRole('slider', { name: 'Clip volume' }).press('Home')
  await expectClips(
    page,
    (list) => list[0]?.volume === 0,
    'Volume clamps to zero'
  )
  await tools.getByRole('button', { name: 'Fade', exact: true }).click()
  const maximum = Number(
    await inspector
      .getByRole('slider', { name: 'Fade in' })
      .getAttribute('aria-valuemax')
  )
  if (Math.round(maximum * 1_000_000) !== playbackUs)
    throw new Error(
      `fade maximum was ${maximum}, expected the sped-up clip duration`
    )
  console.log('ok: Fade is bounded by playback duration')
  const screenshot = process.env.TOOLS_SCREENSHOT
  if (screenshot) await page.screenshot({ path: screenshot })
} finally {
  await browser.close()
  await server.close()
}
