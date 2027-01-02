import { expect } from 'bun:test'
import { resolutionHint } from '@trimo/core'
import { en } from '@trimo/i18n/web'
import { ALL_FORMATS, BlobSource, Input } from 'mediabunny'
import type { Locator } from 'playwright'
import {
  openEditorWith,
  expectProject,
  flow,
  gpuFlow,
  media,
} from './support/app'
import { exportedFile, withoutPickers } from './support/export'
import { closestFrames } from './support/frames'

const hintOf = async (select: Locator) =>
  select
    .page()
    .locator(`[id="${await select.getAttribute('aria-describedby')}"]`)
    .textContent()

flow('the export settings explain each choice', async (page) => {
  await openEditorWith(page, `${media}/trimo-e2e-a.mp4`)
  await expectProject(page, (p) => p.clips.length === 1, 'imported a clip')
  await page.getByRole('button', { name: 'Export', exact: true }).click()
  const dialog = page.getByRole('dialog')
  const frameRate = dialog.getByRole('combobox', { name: 'Frame rate' })
  const quality = dialog.getByRole('combobox', { name: 'Quality' })
  const resolution = dialog.getByRole('combobox', { name: 'Resolution' })
  const codec = dialog.getByRole('combobox', { name: 'Codec' })

  expect(await hintOf(frameRate)).toBe('Smooth motion for everyday videos.')
  await frameRate.selectOption({ label: '24 FPS' })
  expect(await hintOf(frameRate)).toBe('Film look.')

  const recommended = await hintOf(quality)
  expect(recommended).toMatch(/Mbps$/)
  await quality.selectOption({ label: 'High' })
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
    await openEditorWith(page, `${media}/trimo-e2e-a.mp4`)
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
    await withoutPickers(page)
    await openEditorWith(page, [
      `${media}/trimo-e2e-a.mp4`,
      `${media}/trimo-e2e-b.mp4`,
    ])
    await expectProject(page, (p) => p.clips.length === 2, 'imported two clips')
    const download = await exportedFile(page)
    const input = new Input({
      formats: ALL_FORMATS,
      source: new BlobSource(Bun.file(await download.path())),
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

await gpuFlow(
  'exporting at the frame rate of the source keeps every frame once',
  async (page) => {
    const source = `${media}/trimo-e2e-a.mp4`
    await withoutPickers(page)
    await openEditorWith(page, source)
    await expectProject(page, (p) => p.clips.length === 1, 'imported a clip')
    const download = await exportedFile(page)
    expect(await closestFrames(page, await download.path(), source)).toEqual(
      Array.from({ length: 120 }, (_, index) => index)
    )
    console.log('ok: exported the 120 frames of the source in order')
  },
  { timeoutMs: 120_000 }
)
