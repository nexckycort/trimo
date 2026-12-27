import { expect } from 'bun:test'
import type { Page } from 'playwright'
import { encodePeaks } from '../../../packages/web-engine/src/media/peaks-file'
import {
  choose,
  deleteProjectFromHome,
  flow,
  media,
  openEditorWith,
  savedProject,
  until,
} from './support/app'
import { wavOf } from './support/clicks-wav'
import { settledView } from './support/timeline'

const SECONDS = 3
const BELOW_AUDIO_MIDDLE_Y = 176

const readOpfs = (page: Page, path: string) =>
  page.evaluate(async (target) => {
    const [folder = '', name = ''] = target.split('/')
    const root = await navigator.storage.getDirectory()
    const directory = await root.getDirectoryHandle(folder)
    const file = await directory
      .getFileHandle(name)
      .then((handle) => handle.getFile())
      .catch(() => null)
    return (
      file && {
        size: file.size,
        lastModified: file.lastModified,
        base64: new Uint8Array(await file.arrayBuffer()).toBase64(),
      }
    )
  }, path)

const writeOpfs = (page: Page, path: string, bytes: Uint8Array) =>
  page.evaluate(
    async (target) => {
      const [folder = '', name = ''] = target.path.split('/')
      const root = await navigator.storage.getDirectory()
      const directory = await root.getDirectoryHandle(folder)
      const writable = await (
        await directory.getFileHandle(name)
      ).createWritable()
      await writable.write(Uint8Array.fromBase64(target.base64))
      await writable.close()
    },
    { path, base64: Buffer.from(bytes).toString('base64') }
  )

const reload = async (page: Page) => {
  await page.reload()
  await page.waitForFunction(() => 'trimo' in window)
}

const drawsTallWaveform = async (page: Page) => {
  const view = await settledView(page)
  const xAt = (seconds: number) =>
    (seconds - view.startUs / 1_000_000) * view.pxPerSecond
  return page.evaluate(
    ({ from, to, y }) => {
      const canvas = document.querySelector<HTMLCanvasElement>(
        'canvas[aria-label="Timeline"]'
      )!
      const scale = canvas.width / canvas.clientWidth
      const width = Math.floor((to - from) * scale)
      const context = new OffscreenCanvas(width, 1).getContext('2d')!
      context.drawImage(canvas, -Math.floor(from * scale), -y * scale)
      const pixels = context.getImageData(0, 0, width, 1).data
      return pixels.some(
        (value, index) => Math.abs(value - (pixels[index % 4] ?? value)) > 8
      )
    },
    {
      from: xAt(SECONDS * 0.4),
      to: xAt(SECONDS * 0.6),
      y: BELOW_AUDIO_MIDDLE_Y,
    }
  )
}

flow(
  'a reopened project draws its saved waveform, repairs a damaged one and deletes it',
  async (page) => {
    await openEditorWith(page, `${media}/trimo-e2e-a.mp4`)
    const tools = page.getByRole('region', { name: 'Tools' })
    await tools.getByRole('button', { name: 'Edit' }).waitFor()
    await tools.getByRole('button', { name: 'Audio' }).click()
    await choose(
      page,
      () => tools.getByRole('button', { name: 'Music' }).click(),
      {
        name: 'silence.wav',
        mimeType: 'audio/wav',
        buffer: wavOf(SECONDS, () => 0),
      }
    )
    const saved = await until(
      () => savedProject(page),
      (project) => project?.audioClips.length === 1,
      'the project is saved with its music'
    )
    const music = saved!.assets[saved!.audioClips[0]!.assetId]!
    const path = `proxies/${music.id}.v1.peaks`
    const measured = await until(
      () => readOpfs(page, path),
      (file) => file && file.size > 0,
      'the measured waveform is saved'
    )
    expect(await drawsTallWaveform(page)).toBe(false)

    const original = (await readOpfs(page, music.uri))!
    const loud = new Uint8Array(
      encodePeaks(new Float32Array(SECONDS * 50 + 1).fill(1), original)
    )
    await writeOpfs(page, path, loud)
    await reload(page)
    await until(
      () => drawsTallWaveform(page),
      Boolean,
      'the reopened project draws the saved peaks, not decoded silence'
    )

    await writeOpfs(page, path, loud.subarray(0, loud.length - 40))
    await reload(page)
    await until(
      () => readOpfs(page, path),
      (file) => file?.base64 === measured!.base64,
      'a truncated file is decoded again and replaced'
    )
    expect(await drawsTallWaveform(page)).toBe(false)

    await deleteProjectFromHome(page, saved!.name)
    await until(
      () => readOpfs(page, path),
      (file) => file === null,
      'deleting the project deletes its saved waveform'
    )
  }
)
