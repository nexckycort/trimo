import { TEXT_TEMPLATES } from '@trimo/core'
import type { Page } from 'playwright'
import { TEXT_COLORS } from '../src/editor/text/text-colors'
import {
  choose,
  chooseAdded,
  flow,
  media,
  openEditor,
  toolsHome,
  until,
} from './support/app'

const texts = (page: Page) =>
  page.evaluate(() =>
    window.trimo.editorStore.state.history.present.texts.map((text) => ({
      text: text.text,
      color: text.color,
      font: text.font,
      box: text.box ?? null,
      stroke: text.stroke?.color ?? null,
      spans: text.spans ?? [],
      group: text.group ?? null,
      startUs: text.startUs,
      endUs: text.endUs,
    }))
  )

const expectTexts = (
  page: Page,
  check: (list: Awaited<ReturnType<typeof texts>>) => unknown,
  what: string
) => until(() => texts(page), check, what)

const NEON = TEXT_TEMPLATES.find((template) => template.id === 'neon')!
const RED = TEXT_COLORS.find((color) => color.key === 'red')?.hex

const SRT = `1
00:00:00,500 --> 00:00:01,800
Hola a todos

2
00:00:02,000 --> 00:00:03,500
<i>Bienvenidos</i>
`

flow('text styles, word colors and .srt captions', async (page) => {
  await openEditor(page)
  await chooseAdded(
    page,
    () => page.getByRole('button', { name: 'Add media' }).click(),
    `${media}/trimo-e2e-a.mp4`
  )
  const tools = page.getByRole('region', { name: 'Tools' })
  const inspector = page.getByRole('complementary', { name: 'Inspector' })
  await tools.getByRole('button', { name: 'Edit', exact: true }).waitFor()

  await tools.getByRole('button', { name: 'Text', exact: true }).click()
  await tools.getByRole('button', { name: 'Add text' }).click()
  await expectTexts(page, (list) => list.length === 1, 'Add text')
  const field = inspector.getByRole('textbox', { name: 'Text' })
  await field.fill('Hello brave worlde')
  await field.press('Backspace')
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
      list[0]?.font === NEON.font && list[0].stroke === NEON.stroke?.color,
    'apply the Neon template'
  )

  const styleTool = tools.getByRole('button', { name: 'Style', exact: true })
  await styleTool.click()
  const color = inspector.getByLabel('Color: Custom color', { exact: true })
  const [initialColor, ...dragColors] = TEXT_COLORS.filter(
    (swatch) => swatch.hex.toLowerCase() !== NEON.color.toLowerCase()
  )
    .slice(0, 4)
    .map((swatch) => swatch.hex.toLowerCase())
  if (!initialColor) throw new Error('Missing initial color')
  await color.fill(initialColor)
  await color.evaluate((input, colors) => {
    if (!(input instanceof HTMLInputElement)) return
    colors.slice(0, -1).forEach((value) => {
      input.value = value
      input.dispatchEvent(new Event('input', { bubbles: true }))
    })
    input.value = colors.at(-1)!
    input.dispatchEvent(new Event('change', { bubbles: true }))
  }, dragColors)
  await expectTexts(
    page,
    (list) => list[0]?.color === dragColors.at(-1),
    'save the final custom color'
  )
  await styleTool.focus()
  await page.keyboard.press('Control+z')
  await expectTexts(
    page,
    (list) => list[0]?.color === initialColor,
    'undo the entire color drag'
  )
  await page.keyboard.press('Control+z')
  await expectTexts(
    page,
    (list) => list[0]?.color === NEON.color,
    'undo the previous color edit'
  )

  await inspector.getByRole('button', { name: 'Background' }).click()
  await inspector
    .getByRole('radiogroup', { name: 'Background color' })
    .getByRole('radio', { name: 'Red' })
    .click()
  await inspector.getByRole('button', { name: 'Each line' }).click()
  await expectTexts(
    page,
    (list) => list[0]?.box?.color === RED && list[0]?.box?.lines === true,
    'color the box of each line'
  )
  await inspector.getByRole('button', { name: 'Background' }).click()
  await expectTexts(
    page,
    (list) => list[0]?.box === null,
    'turning the background off forgets its box'
  )
  await styleTool.focus()
  await page.keyboard.press('Control+z')
  await page.keyboard.press('Control+z')
  await page.keyboard.press('Control+z')
  await page.keyboard.press('Control+z')

  await tools.getByRole('button', { name: 'Words' }).click()
  await inspector.getByRole('button', { name: 'brave' }).click()
  await inspector
    .getByRole('radiogroup', { name: 'Word color' })
    .getByRole('radio', { name: 'Red' })
    .click()
  await expectTexts(
    page,
    (list) =>
      JSON.stringify(list[0]?.spans) ===
      JSON.stringify([{ start: 6, end: 11, color: RED }]),
    'color one word'
  )

  await page.keyboard.press('Control+z')
  await expectTexts(
    page,
    (list) => list[0]?.spans.length === 0 && list[0].font === 'Poppins-Bold',
    'undo steps back over the word style only'
  )

  await toolsHome(page)
  await page.route(/\/assets\/whisper\.worker-[\w-]+\.js$/, (route) =>
    route.fulfill({
      contentType: 'text/javascript',
      headers: { 'Cross-Origin-Embedder-Policy': 'require-corp' },
      body: `
        self.onmessage = ({ data }) => {
          if (data.type === 'check') postMessage({ type: 'checked', cached: true })
          if (data.type === 'transcribe') postMessage({ type: 'progress', progress: 0.25 })
        }
      `,
    })
  )
  await tools.getByRole('button', { name: 'Text', exact: true }).click()
  await tools.getByRole('button', { name: 'Captions' }).click()
  await choose(
    page,
    () =>
      inspector.getByRole('button', { name: 'Import .srt or .vtt' }).click(),
    {
      name: 'captions.srt',
      mimeType: 'application/x-subrip',
      buffer: Buffer.from(SRT),
    }
  )
  await expectTexts(
    page,
    (list) =>
      JSON.stringify(
        list
          .filter((text) => text.group === 'captions')
          .map((text) => [text.text, text.startUs, text.endUs])
      ) ===
      JSON.stringify([
        ['Hola a todos', 500_000, 1_800_000],
        ['Bienvenidos', 2_000_000, 3_500_000],
      ]),
    'import an .srt as captions'
  )
  const regenerate = inspector.getByRole('button', { name: 'Generate again' })
  await regenerate.click()
  await inspector.locator('[role=progressbar][aria-valuenow="25"]').waitFor()
  await inspector.getByRole('button', { name: 'Close', exact: true }).click()
  await tools.getByRole('button', { name: 'Captions' }).click()
  await regenerate.waitFor()
  console.log('ok: closing the caption panel cancels transcription')
})
