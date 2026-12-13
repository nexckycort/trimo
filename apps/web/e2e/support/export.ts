import { createLoudnessMeter } from '@trimo/core'
import type { Locator, Page } from 'playwright'
import { chooseAdded, expectProject, media, openEditor } from './app'

export const withoutPickers = (page: Page) =>
  page.addInitScript(() => {
    Reflect.deleteProperty(window, 'showSaveFilePicker')
    Reflect.deleteProperty(window, 'showDirectoryPicker')
  })

export const openExportDialog = async (page: Page, clips = 2) => {
  await openEditor(page)
  await chooseAdded(
    page,
    () => page.getByRole('button', { name: 'Add media' }).click(),
    [`${media}/trimo-e2e-a.mp4`, `${media}/trimo-e2e-b.mp4`].slice(0, clips)
  )
  await expectProject(
    page,
    (current) => current.clips.length === clips,
    `imported ${clips} clips`
  )
  await page.getByRole('button', { name: 'Export', exact: true }).click()
  return page.getByRole('dialog')
}

export const startExport = async (dialog: Locator) => {
  await dialog.getByRole('button', { name: 'Export', exact: true }).click()
}

export const downloadsOf = async (page: Page, count: number) => {
  const downloads: { name: string; path: string }[] = []
  page.on('download', (download) => {
    void download
      .path()
      .then((path) =>
        downloads.push({ name: download.suggestedFilename(), path })
      )
  })
  const status = page.getByRole('region', { name: 'Export', exact: true })
  await status.locator('progress[value="100"]').waitFor({ timeout: 90_000 })
  await status.getByRole('button', { name: 'Download', exact: true }).click()
  const deadline = Date.now() + 15_000
  while (downloads.length < count && Date.now() < deadline) await Bun.sleep(50)
  if (downloads.length < count)
    throw new Error(`Expected ${count} downloads, got ${downloads.length}`)
  return downloads
}

export const measureWav = async (path: string) => {
  const bytes = new Uint8Array(await Bun.file(path).arrayBuffer())
  const view = new DataView(bytes.buffer)
  const channels = view.getUint16(22, true)
  const rate = view.getUint32(24, true)
  const dataBytes = view.getUint32(40, true)
  const frames = dataBytes / (2 * channels)
  const meter = createLoudnessMeter(channels, rate)
  const block = 4800 * channels
  for (let offset = 0; offset < frames * channels; offset += block) {
    const length = Math.min(block, frames * channels - offset)
    const samples = new Float32Array(length)
    for (let index = 0; index < length; index++)
      samples[index] = view.getInt16(44 + (offset + index) * 2, true) / 32768
    meter.add(samples)
  }
  return {
    riff: String.fromCharCode(...bytes.slice(0, 4)),
    wave: String.fromCharCode(...bytes.slice(8, 12)),
    channels,
    rate,
    seconds: frames / rate,
    ...meter.finish(),
  }
}

export const toneLevelDb = async (
  path: string,
  hz: number,
  fromSeconds: number,
  toSeconds: number
) => {
  const bytes = new Uint8Array(await Bun.file(path).arrayBuffer())
  const view = new DataView(bytes.buffer)
  const channels = view.getUint16(22, true)
  const rate = view.getUint32(24, true)
  const from = Math.round(fromSeconds * rate)
  const to = Math.round(toSeconds * rate)
  const step = (2 * Math.PI * hz) / rate
  const { sin, cos } = Array.from({ length: to - from }).reduce<{
    sin: number
    cos: number
  }>(
    (sum, _, index) => {
      const sample =
        view.getInt16(44 + (from + index) * channels * 2, true) / 32768
      const phase = step * (from + index)
      return {
        sin: sum.sin + sample * Math.sin(phase),
        cos: sum.cos + sample * Math.cos(phase),
      }
    },
    { sin: 0, cos: 0 }
  )
  return 20 * Math.log10((2 * Math.hypot(sin, cos)) / (to - from))
}
