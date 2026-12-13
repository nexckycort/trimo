import { expect } from 'bun:test'
import { gifSize } from '@trimo/core'
import { en } from '@trimo/i18n/web'
import { ALL_FORMATS, BlobSource, Input } from 'mediabunny'
import { gpuFlow, project } from './support/app'
import { importCaptions } from './support/captions'
import {
  downloadsOf,
  openExportDialog,
  startExport,
  withoutPickers,
} from './support/export'

const copy = en.webExport

await gpuFlow(
  'exporting a GIF loops silently at the chosen width and frame rate',
  async (page) => {
    await withoutPickers(page)
    const dialog = await openExportDialog(page)
    await dialog
      .getByRole('combobox', { name: /^Format/ })
      .selectOption({ label: copy.formats.gif })
    await dialog.getByRole('combobox', { name: 'Width' }).selectOption('320')
    await dialog
      .getByRole('combobox', { name: 'Frame rate' })
      .selectOption('10')
    await startExport(dialog)
    const [gif] = await downloadsOf(page, 1)
    expect(gif?.name).toEndWith('.gif')
    const bytes = new Uint8Array(await Bun.file(gif?.path ?? '').arrayBuffer())
    expect(String.fromCharCode(...bytes.slice(0, 6))).toBe('GIF89a')
    const decoded = await page.evaluate(async (data) => {
      const decoder = new ImageDecoder({
        data: new Uint8Array(data),
        type: 'image/gif',
      })
      await decoder.tracks.ready
      const track = decoder.tracks.selectedTrack!
      const first = await decoder.decode({ frameIndex: 0 })
      const last = await decoder.decode({ frameIndex: track.frameCount - 1 })
      return {
        frames: track.frameCount,
        repetitions: track.repetitionCount,
        width: first.image.displayWidth,
        height: first.image.displayHeight,
        lastWidth: last.image.displayWidth,
      }
    }, Array.from(bytes))
    expect(decoded.width).toBe(320)
    expect(decoded.height).toBe(
      gifSize((await project(page)).canvas, 320).height
    )
    expect(decoded.lastWidth).toBe(320)
    expect(decoded.frames).toBe(80)
    expect(decoded.repetitions).toBe(Infinity)
    expect(bytes.length).toBeLessThan(20_000_000)
    console.log(
      `ok: ${decoded.frames}-frame looping GIF, ${bytes.length} bytes`
    )
  },
  { timeoutMs: 150_000 }
)

await gpuFlow(
  'a size limit keeps the video under the chosen megabytes',
  async (page) => {
    await withoutPickers(page)
    const dialog = await openExportDialog(page)
    await dialog
      .getByRole('combobox', { name: 'Maximum file size' })
      .selectOption({ label: 'Custom…' })
    await dialog.getByRole('spinbutton', { name: 'Limit in MB' }).fill('1.5')
    await dialog.getByText(copy.sizeLimitHint).waitFor()
    await startExport(dialog)
    const [video] = await downloadsOf(page, 1)
    const size = Bun.file(video?.path ?? '').size
    expect(size).toBeLessThanOrEqual(1_500_000)
    expect(size).toBeGreaterThan(300_000)
    const input = new Input({
      formats: ALL_FORMATS,
      source: new BlobSource(Bun.file(video?.path ?? '')),
    })
    expect(Math.abs((await input.computeDuration()) - 8)).toBeLessThan(0.1)
    expect(await input.getPrimaryAudioTrack()).not.toBeNull()
    input.dispose()
    console.log(`ok: ${size} bytes under a 1.5 MB limit`)
  },
  { timeoutMs: 150_000 }
)

await gpuFlow(
  'subtitles are saved next to the video as SRT and VTT',
  async (page) => {
    await withoutPickers(page)
    const dialog = await openExportDialog(page, 1)
    await dialog.getByRole('button', { name: 'Cancel' }).click()
    await importCaptions(page)
    await page.getByRole('button', { name: 'Export', exact: true }).click()
    const again = page.getByRole('dialog')
    await again.getByRole('checkbox', { name: 'Also save subtitles' }).check()
    await again
      .getByRole('combobox', { name: 'Subtitle format' })
      .selectOption({ label: copy.subtitleFormats.both })
    await startExport(again)
    const files = await downloadsOf(page, 3)
    const names = files.map((file) => file.name).sort()
    const stem = names[0]?.replace(/\.[^.]+$/, '') ?? ''
    expect(names).toEqual([`${stem}.mp4`, `${stem}.srt`, `${stem}.vtt`])
    const text = async (extension: string) =>
      Bun.file(
        files.find((file) => file.name.endsWith(extension))?.path ?? ''
      ).text()
    expect(await text('.srt')).toContain('00:00:00,500 --> 00:00:01,800')
    expect(await text('.srt')).toContain('Hola a todos')
    expect(await text('.vtt')).toStartWith('WEBVTT')
    expect(await text('.vtt')).toContain('00:00:02.000 --> 00:00:03.500')
    console.log('ok: the video comes with SRT and VTT sidecars')
  },
  { timeoutMs: 150_000 }
)
