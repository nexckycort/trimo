import { expect } from 'bun:test'
import { en } from '@trimo/i18n/web'
import type { Locator } from 'playwright'
import { flow, gpuFlow } from './support/app'
import {
  downloadsOf,
  measureWav,
  openExportDialog,
  startExport,
  withoutPickers,
} from './support/export'

const copy = en.webExport

const description = (dialog: Locator) =>
  dialog.locator('[data-slot="dialog-description"]')

flow('the export dialog adapts to each format', async (page) => {
  const dialog = await openExportDialog(page)
  const format = dialog.getByRole('combobox', { name: /^Format/ })
  expect(await format.locator('option').allTextContents()).toEqual([
    copy.formats.video,
    copy.formats.gif,
    copy.formats.audio,
    copy.formats.fcpxml,
  ])
  await description(dialog)
    .getByText(/Estimated file size: \d/)
    .waitFor()
  await dialog.getByRole('combobox', { name: 'Loudness' }).waitFor()
  const subtitles = dialog.getByRole('checkbox', {
    name: 'Also save subtitles',
  })
  expect(await subtitles.isDisabled()).toBe(true)
  await dialog.getByText(copy.subtitlesNone).waitFor()

  const limit = dialog.getByRole('combobox', { name: 'Maximum file size' })
  const before = await description(dialog).textContent()
  await limit.selectOption({ label: 'Under 10 MB' })
  await dialog.getByText(copy.sizeLimitHint).waitFor()
  await limit.selectOption({ label: 'Custom…' })
  await dialog.getByRole('spinbutton', { name: 'Limit in MB' }).fill('0.25')
  await dialog.getByText(/This limit is too small/).waitFor()
  expect(
    await dialog
      .getByRole('button', { name: 'Export', exact: true })
      .isEnabled()
  ).toBe(true)
  await dialog.getByRole('spinbutton', { name: 'Limit in MB' }).fill('2')
  await dialog.getByText(copy.sizeLimitHint).waitFor()
  expect(await description(dialog).textContent()).not.toBe(before)

  await format.selectOption({ label: copy.formats.gif })
  await dialog.getByRole('combobox', { name: 'Width' }).waitFor()
  await dialog.getByRole('combobox', { name: 'Frame rate' }).waitFor()
  await dialog.getByText(copy.gifHint).waitFor()
  expect(await dialog.getByRole('combobox', { name: 'Loudness' }).count()).toBe(
    0
  )
  await dialog.getByRole('combobox', { name: 'Width' }).selectOption('320')
  const small = await description(dialog).textContent()
  await dialog.getByRole('combobox', { name: 'Width' }).selectOption('640')
  expect(await description(dialog).textContent()).not.toBe(small)

  await format.selectOption({ label: copy.formats.audio })
  const container = dialog.getByRole('combobox', { name: 'Audio format' })
  await container.selectOption({ label: copy.audioContainers.m4a })
  const compressed = await description(dialog).textContent()
  await container.selectOption({ label: copy.audioContainers.wav })
  await dialog.getByRole('combobox', { name: 'Loudness' }).waitFor()
  await description(dialog)
    .getByText(/^Audio only · Estimated file size/)
    .waitFor()
  expect(await description(dialog).textContent()).not.toBe(compressed)

  await format.selectOption({ label: copy.formats.fcpxml })
  await dialog.getByText(copy.fcpxmlNote).waitFor()
  console.log('ok: the dialog shows the right fields and estimate per format')
})

flow('the export dialog remembers the format', async (page) => {
  const dialog = await openExportDialog(page, 1)
  await dialog
    .getByRole('combobox', { name: /^Format/ })
    .selectOption({ label: copy.formats.gif })
  await dialog.getByRole('button', { name: 'Cancel' }).click()
  await page.getByRole('button', { name: 'Export', exact: true }).click()
  expect(
    await page
      .getByRole('dialog')
      .getByRole('combobox', { name: /^Format/ })
      .inputValue()
  ).toBe('gif')
})

flow(
  'exporting FCPXML saves a timeline Final Cut Pro can open',
  async (page) => {
    await withoutPickers(page)
    const dialog = await openExportDialog(page)
    await dialog
      .getByRole('combobox', { name: /^Format/ })
      .selectOption({ label: copy.formats.fcpxml })
    await startExport(dialog)
    const [file] = await downloadsOf(page, 1)
    expect(file?.name).toEndWith('.fcpxml')
    const xml = await Bun.file(file?.path ?? '').text()
    const parsed = await page.evaluate((text) => {
      const doc = new DOMParser().parseFromString(text, 'application/xml')
      return {
        error: doc.querySelector('parsererror')?.textContent ?? null,
        version: doc.documentElement.getAttribute('version'),
        assets: doc.querySelectorAll('asset').length,
        spine: doc.querySelectorAll('spine > asset-clip').length,
        duration: doc.querySelector('sequence')?.getAttribute('duration'),
        sources: [...doc.querySelectorAll('asset')].map((asset) =>
          asset.getAttribute('src')
        ),
      }
    }, xml)
    expect(parsed.error).toBeNull()
    expect(parsed.version).toBe('1.9')
    expect(parsed.assets).toBe(2)
    expect(parsed.spine).toBe(2)
    expect(parsed.sources.every((src) => src?.startsWith('Media/'))).toBe(true)
    expect(parsed.duration).toBe('8s')
    console.log('ok: exported a well-formed FCPXML with both clips')
  }
)

await gpuFlow(
  'exporting audio as WAV normalizes the loudness',
  async (page) => {
    await withoutPickers(page)
    const dialog = await openExportDialog(page)
    await dialog
      .getByRole('combobox', { name: /^Format/ })
      .selectOption({ label: copy.formats.audio })
    await dialog
      .getByRole('combobox', { name: 'Audio format' })
      .selectOption({ label: copy.audioContainers.wav })
    await startExport(dialog)
    const firstBatch = await downloadsOf(page, 1)
    const [plain] = firstBatch
    const natural = await measureWav(plain?.path ?? '')
    expect(natural.riff).toBe('RIFF')
    expect(natural.wave).toBe('WAVE')
    expect(natural.channels).toBe(2)
    expect(natural.rate).toBe(48_000)
    expect(Math.abs(natural.seconds - 8)).toBeLessThan(0.1)
    expect(plain?.name).toEndWith('.wav')

    await page.getByRole('button', { name: 'Export', exact: true }).click()
    const again = page.getByRole('dialog')
    await again
      .getByRole('combobox', { name: 'Loudness' })
      .selectOption({ label: copy.loudnessOptions.broadcast })
    await startExport(again)
    const [normalized] = await downloadsOf(page, 1)
    expect(firstBatch).toHaveLength(1)
    const measured = await measureWav(normalized?.path ?? '')
    expect(Math.abs(measured.seconds - natural.seconds)).toBeLessThan(0.01)
    expect(measured.truePeakDbtp ?? -99).toBeLessThanOrEqual(-0.9)
    const reached = Math.abs((measured.integratedLufs ?? -99) + 23) < 0.7
    const limited = Math.abs((measured.truePeakDbtp ?? -99) + 1) < 0.4
    expect(reached || limited).toBe(true)
    expect(measured.integratedLufs).not.toBeCloseTo(
      natural.integratedLufs ?? 0,
      0
    )
    console.log(
      `ok: loudness ${natural.integratedLufs?.toFixed(1)} → ${measured.integratedLufs?.toFixed(1)} LUFS`
    )
  },
  { timeoutMs: 150_000 }
)
