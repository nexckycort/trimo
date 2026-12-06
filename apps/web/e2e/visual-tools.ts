import { DEFAULT_CHROMA, type Project } from '@trimo/core'
import { chromium, type Page } from 'playwright'
import { createServer } from 'vite'

const root = `${import.meta.dir}/..`
const media = `${root}/../mobile-e2e/fixtures/media`

const server = await createServer({
  root,
  logLevel: 'warn',
  server: { port: 0, strictPort: false },
})
await server.listen()
const browser = await chromium.launch({ channel: 'chrome', headless: true })

const project = (page: Page) =>
  page.evaluate(async (): Promise<Project> => {
    const { editorStore } = await import('/src/editor/editor-store.ts')
    return editorStore.state.history.present
  })

const expectProject = async (
  page: Page,
  check: (current: Project) => boolean,
  what: string
) => {
  const deadline = Date.now() + 10_000
  while (Date.now() < deadline) {
    if (check(await project(page))) return console.log(`ok: ${what}`)
    await page.waitForTimeout(100)
  }
  throw new Error(`${what}: ${JSON.stringify(await project(page))}`)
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
  const tools = page.getByRole('region', { name: 'Tools' })
  const inspector = page.getByRole('complementary', { name: 'Inspector' })

  const clips = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: 'Add media' }).click()
  await (
    await clips
  ).setFiles([`${media}/trimo-e2e-a.mp4`, `${media}/trimo-e2e-b.mp4`])
  await expectProject(page, (p) => p.clips.length === 2, 'imported two clips')

  const logo = page.waitForEvent('filechooser')
  await tools.getByRole('button', { name: 'Overlay', exact: true }).click()
  await (await logo).setFiles(`${media}/trimo-e2e-logo.png`)
  await expectProject(page, (p) => p.overlays.length === 1, 'added an overlay')

  await tools.getByRole('button', { name: 'Opacity' }).click()
  await inspector.getByRole('slider', { name: 'Opacity' }).press('Home')
  await expectProject(
    page,
    (p) => p.overlays[0]?.transform.opacity === 0,
    'Opacity commits through the keyboard'
  )
  await page.keyboard.press('Control+z')
  await expectProject(
    page,
    (p) => p.overlays[0]?.transform.opacity === 1,
    'undo restores the opacity'
  )

  await page.keyboard.press('a')
  await inspector.getByRole('slider', { name: 'Brightness' }).press('End')
  await expectProject(
    page,
    (p) => p.overlays[0]?.adjust?.brightness === 1,
    'Adjust sets the overlay brightness'
  )

  await page.keyboard.press('c')
  await inspector.getByRole('radio', { name: 'Screen green' }).click()
  await expectProject(
    page,
    (p) =>
      (p.overlays[0]?.chroma?.color ?? DEFAULT_CHROMA.color) !==
      DEFAULT_CHROMA.color,
    'Chroma key picks the key color'
  )

  await page.keyboard.press('m')
  await inspector.getByRole('radio', { name: 'Heart' }).click()
  await inspector.getByRole('switch', { name: 'Invert' }).check()
  await expectProject(
    page,
    (p) => p.overlays[0]?.mask?.shape === 'heart' && p.overlays[0].mask.invert,
    'Mask shape and invert'
  )

  await tools.getByRole('button', { name: 'Blend' }).click()
  await inspector.getByRole('radio', { name: 'Screen' }).click()
  await expectProject(
    page,
    (p) => p.overlays[0]?.blend === 'screen',
    'Blend mode'
  )

  await page.keyboard.press('Escape')
  await page.keyboard.press('Escape')
  await page.keyboard.press('e')
  await page.keyboard.press('t')
  await inspector.getByRole('radio', { name: 'Wipe' }).click()
  await expectProject(
    page,
    (p) => p.clips[0]?.transition?.kind === 'wipe',
    'Transition between the clips'
  )

  await page.keyboard.press('Escape')
  await page.keyboard.press('Escape')
  await tools.getByRole('button', { name: 'Filters' }).click()
  await tools.getByRole('button', { name: 'Clip filter' }).click()
  await inspector.getByRole('radio', { name: 'Sepia' }).click()
  await inspector
    .getByRole('slider', { name: 'Filter intensity' })
    .press('Home')
  await expectProject(
    page,
    (p) => p.clips[0]?.filter === 'sepia' && p.clips[0].filterIntensity === 0,
    'Clip filter and intensity'
  )
  await page.keyboard.press('Control+z')
  await page.keyboard.press('Control+z')
  await expectProject(
    page,
    (p) => (p.clips[0]?.filter ?? null) === null,
    'undo removes the filter'
  )
  const screenshot = process.env.VISUAL_TOOLS_SCREENSHOT
  if (screenshot) await page.screenshot({ path: screenshot })
} finally {
  await browser.close()
  await server.close()
}
