import { expect } from 'bun:test'
import { ALL_FORMATS, BlobSource, Input } from 'mediabunny'
import {
  choose,
  expectProject,
  gpuFlow,
  media,
  openEditor,
} from './support/app'

await gpuFlow(
  'exporting renders an H.264 video of the timeline',
  async (page) => {
    await page.addInitScript(() =>
      Reflect.deleteProperty(window, 'showSaveFilePicker')
    )
    await openEditor(page)
    await choose(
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
