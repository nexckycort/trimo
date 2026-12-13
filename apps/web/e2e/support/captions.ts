import type { Page } from 'playwright'
import { choose } from './app'

const SRT = `1
00:00:00,500 --> 00:00:01,800
Hola a todos

2
00:00:02,000 --> 00:00:03,500
Bienvenidos
`

export const importCaptions = async (page: Page) => {
  const tools = page.getByRole('region', { name: 'Tools' })
  const inspector = page.getByRole('complementary', { name: 'Inspector' })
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
  await page.waitForFunction(() =>
    window.trimo.editorStore.state.history.present.texts.some(
      (text) => text.group === 'captions'
    )
  )
  await inspector.getByRole('button', { name: 'Close', exact: true }).click()
}
