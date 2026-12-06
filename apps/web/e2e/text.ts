import { TEXT_TEMPLATES } from '@trimo/core'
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

const texts = (page: Page) =>
  page.evaluate(async () => {
    const { editorStore } = await import('/src/editor/editor-store.ts')
    return editorStore.state.history.present.texts.map((text) => ({
      text: text.text,
      font: text.font,
      stroke: text.stroke?.color ?? null,
      spans: text.spans ?? [],
      startUs: text.startUs,
      endUs: text.endUs,
    }))
  })

const expectTexts = async (
  page: Page,
  check: (list: Awaited<ReturnType<typeof texts>>) => boolean,
  what: string
) => {
  const deadline = Date.now() + 10_000
  while (Date.now() < deadline) {
    if (check(await texts(page))) return console.log(`ok: ${what}`)
    await page.waitForTimeout(100)
  }
  throw new Error(`${what}: ${JSON.stringify(await texts(page))}`)
}

const NEON = TEXT_TEMPLATES.find((template) => template.id === 'neon')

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
  const tools = page.getByRole('region', { name: 'Tools' })
  const inspector = page.getByRole('complementary', { name: 'Inspector' })
  await tools.getByRole('button', { name: 'Edit', exact: true }).waitFor()

  await tools.getByRole('button', { name: 'Text', exact: true }).click()
  await tools.getByRole('button', { name: 'Add text' }).click()
  await expectTexts(page, (list) => list.length === 1, 'Add text')
  const field = inspector.getByRole('textbox', { name: 'Text' })
  await field.fill('Hello brave world')
  await field.press('Control+Enter')
  await expectTexts(
    page,
    (list) => list[0]?.text === 'Hello brave world',
    'edit the text in place'
  )

  await inspector.getByRole('radio', { name: 'Neon' }).click()
  await expectTexts(
    page,
    (list) =>
      list[0]?.font === NEON?.font && list[0].stroke === NEON.stroke?.color,
    'apply the Neon template'
  )

  await page.keyboard.press('Control+z')
  await expectTexts(
    page,
    (list) =>
      list[0]?.text === 'Hello brave world' && list[0].font !== NEON?.font,
    'undo steps back over the template only'
  )
  const screenshot = process.env.TEXT_SCREENSHOT
  if (screenshot) await page.screenshot({ path: screenshot })
} finally {
  await browser.close()
  await server.close()
}
