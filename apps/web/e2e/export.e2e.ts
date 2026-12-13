import { expect } from 'bun:test'
import { resolutionHint } from '@trimo/core'
import { en } from '@trimo/i18n/web'
import { ALL_FORMATS, BlobSource, Input } from 'mediabunny'
import type { Locator } from 'playwright'
import {
  chooseAdded,
  expectProject,
  flow,
  gpuFlow,
  media,
  openEditor,
} from './support/app'

const hintOf = async (select: Locator) =>
  select
    .page()
    .locator(`[id="${await select.getAttribute('aria-describedby')}"]`)
    .textContent()

flow('the export settings explain each choice', async (page) => {
  await openEditor(page)
  await chooseAdded(
    page,
    () => page.getByRole('button', { name: 'Add media' }).click(),
    `${media}/trimo-e2e-a.mp4`
  )
  await expectProject(page, (p) => p.clips.length === 1, 'imported a clip')
  await page.getByRole('button', { name: 'Export', exact: true }).click()
  const dialog = page.getByRole('dialog')
  const frameRate = dialog.getByRole('combobox', { name: 'Frame rate' })
  const quality = dialog.getByRole('combobox', { name: 'Quality' })
  const resolution = dialog.getByRole('combobox', { name: 'Resolution' })
  const codec = dialog.getByRole('combobox', { name: 'Codec' })

  expect(await hintOf(frameRate)).toBe('Standard for most videos')
  await frameRate.selectOption({ label: '24 fps' })
  expect(await hintOf(frameRate)).toBe('Film look')

  const recommended = await hintOf(quality)
  expect(recommended).toMatch(/Mbps$/)
  await quality.selectOption({ label: 'Higher' })
  expect(await hintOf(quality)).not.toBe(recommended)

  for (const label of await resolution.locator('option').allTextContents()) {
    await resolution.selectOption({ label })
    expect(await hintOf(resolution)).toBe(
      en.export.resolutionHints[
        resolutionHint(Number(await resolution.inputValue()))
      ]
    )
  }

  expect(await hintOf(codec)).toBe('H.264, most compatible')
  await dialog.getByText(en.webExport.formatHints.video).waitFor()
  console.log('ok: every export setting shows its hint')
})

flow(
  'clips smaller than 1080p still export at 1080p by default',
  async (page) => {
    await openEditor(page)
    await chooseAdded(
      page,
      () => page.getByRole('button', { name: 'Add media' }).click(),
      `${media}/trimo-e2e-a.mp4`
    )
    await expectProject(page, (p) => p.clips.length === 1, 'imported a clip')
    await page.getByRole('button', { name: 'Export', exact: true }).click()
    const resolution = page
      .getByRole('dialog')
      .getByRole('combobox', { name: 'Resolution' })
    expect(await resolution.locator('option').allTextContents()).toContain(
      '1080p'
    )
    expect(await resolution.inputValue()).toBe('1080')
  }
)

await gpuFlow(
  'exporting renders an H.264 video of the timeline',
  async (page) => {
    await page.addInitScript(() =>
      Reflect.deleteProperty(window, 'showSaveFilePicker')
    )
    await openEditor(page)
    await chooseAdded(
      page,
      () => page.getByRole('button', { name: 'Add media' }).click(),
      [`${media}/trimo-e2e-a.mp4`, `${media}/trimo-e2e-b.mp4`]
    )
    await expectProject(page, (p) => p.clips.length === 2, 'imported two clips')
    await page.getByRole('button', { name: 'Export', exact: true }).click()
    await page
      .getByRole('dialog')
      .getByRole('button', { name: 'Export', exact: true })
      .click()
    const status = page.getByRole('region', { name: 'Export', exact: true })
    await status.locator('progress[value="100"]').waitFor({ timeout: 60_000 })
    const download = page.waitForEvent('download')
    await status.getByRole('button', { name: 'Download', exact: true }).click()
    const input = new Input({
      formats: ALL_FORMATS,
      source: new BlobSource(Bun.file(await (await download).path())),
    })
    const video = await input.getPrimaryVideoTrack()
    expect(video?.codec).toBe('avc')
    expect(await input.getPrimaryAudioTrack()).not.toBeNull()
    expect(Math.abs((await input.computeDuration()) - 8)).toBeLessThan(0.1)
    input.dispose()
    console.log('ok: exported 8 s of H.264 with audio')
  },
  { timeoutMs: 120_000 }
)
