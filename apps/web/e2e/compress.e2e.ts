import { expect } from 'bun:test'
import {
  ALL_FORMATS,
  BufferSource,
  Input,
  type BufferTarget,
  type CanvasSource,
  type Mp4OutputFormat,
  type Output,
} from 'mediabunny'
import type { FileChooser, Page } from 'playwright'
import {
  choose,
  flow,
  gpuFlow,
  media,
  openApp,
  root,
  until,
} from './support/app'

const fixture = `${media}/trimo-e2e-a.mp4`

type Muxer = {
  BufferTarget: typeof BufferTarget
  CanvasSource: typeof CanvasSource
  Mp4OutputFormat: typeof Mp4OutputFormat
  Output: typeof Output
}

const openCompress = async (page: Page) => {
  await openApp(page)
  await page.getByRole('link', { name: 'Compress video' }).click()
  await page.waitForURL(/\/compress/)
}

const compress = async (
  page: Page,
  files: Parameters<FileChooser['setFiles']>[0]
) => {
  await choose(
    page,
    () => page.getByRole('button', { name: 'Choose videos' }).click(),
    files
  )
  await page.getByRole('radio', { name: 'Size' }).click()
  await page.getByRole('button', { name: 'Compress', exact: true }).click()
  const save = page.getByRole('button', { name: 'Save' })
  await save.waitFor({ timeout: 60_000 })
  await page.evaluate(() =>
    Reflect.deleteProperty(window, 'showSaveFilePicker')
  )
  const download = page.waitForEvent('download')
  await save.click()
  const saved = await download
  const bytes = await Bun.file(await saved.path()).arrayBuffer()
  const input = new Input({
    formats: ALL_FORMATS,
    source: new BufferSource(bytes),
  })
  const result = {
    name: saved.suggestedFilename(),
    bytes: bytes.byteLength,
    codec: (await input.getPrimaryVideoTrack())?.codec,
    seconds: await input.computeDuration(),
  }
  input.dispose()
  return result
}

const noisyVideo = async (page: Page) => {
  await page.route('**/e2e/mediabunny.mjs', (route) =>
    route.fulfill({
      path: `${root}/node_modules/mediabunny/dist/bundles/mediabunny.min.mjs`,
      contentType: 'text/javascript',
    })
  )
  const base64 = await page.evaluate(async () => {
    const { BufferTarget, CanvasSource, Mp4OutputFormat, Output } =
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the page loads mediabunny's bundle at runtime
      (await import(`${location.origin}/e2e/mediabunny.mjs`)) as Muxer
    const canvas = new OffscreenCanvas(640, 360)
    const context = canvas.getContext('2d')!
    const output = new Output({
      format: new Mp4OutputFormat(),
      target: new BufferTarget(),
    })
    const video = new CanvasSource(canvas, { codec: 'avc', bitrate: 4_000_000 })
    output.addVideoTrack(video, { frameRate: 30 })
    await output.start()
    const pixels = context.createImageData(640, 360)
    for (let frame = 0; frame < 120; frame++) {
      crypto.getRandomValues(pixels.data.subarray(0, 65_536))
      pixels.data.copyWithin(65_536, 0)
      context.putImageData(pixels, 0, 0)
      await video.add(frame / 30, 1 / 30)
    }
    await output.finalize()
    const bytes = new Uint8Array(output.target.buffer!)
    return btoa(
      Array.from({ length: Math.ceil(bytes.length / 0x8000) }, (_, chunk) =>
        String.fromCharCode(
          ...bytes.subarray(chunk * 0x8000, (chunk + 1) * 0x8000)
        )
      ).join('')
    )
  })
  return Buffer.from(base64, 'base64')
}

flow('compressing a tiny video keeps the original', async (page) => {
  await openCompress(page)
  const tiny = await compress(page, fixture)
  expect(tiny.name).toBe('trimo-e2e-a.mp4')
  expect(tiny.bytes).toBe(Bun.file(fixture).size)
  expect(
    await page.getByRole('radio', { name: 'Size' }).getAttribute('aria-checked')
  ).toBe('true')
})

await gpuFlow(
  'compressing a noisy video re-encodes it smaller as H.264',
  async (page) => {
    await openCompress(page)
    const noisy = await noisyVideo(page)
    const output = await compress(page, {
      name: 'noisy.mp4',
      mimeType: 'video/mp4',
      buffer: noisy,
    })
    expect(output.name).toEndWith('-compressed.mp4')
    expect(output.bytes).toBeLessThan(noisy.byteLength)
    expect(output.codec).toBe('avc')
    expect(Math.abs(output.seconds - 4)).toBeLessThanOrEqual(0.2)
  }
)

flow(
  'compressing two videos lists each one with its own save',
  async (page) => {
    await openCompress(page)
    await choose(
      page,
      () => page.getByRole('button', { name: 'Choose videos' }).click(),
      [fixture, `${media}/trimo-e2e-b.mp4`]
    )
    await page.getByText(/^2 videos · /).waitFor()
    await page.getByRole('radio', { name: 'Size' }).click()
    await page.getByRole('button', { name: 'Compress', exact: true }).click()
    const queue = page.getByRole('list', { name: 'Videos to compress' })
    await queue.getByRole('button', { name: 'Save trimo-e2e-b.mp4' }).waitFor()
    await page.evaluate(() =>
      Reflect.deleteProperty(window, 'showSaveFilePicker')
    )
    const download = page.waitForEvent('download')
    await queue.getByRole('button', { name: 'Save trimo-e2e-a.mp4' }).click()
    expect((await download).suggestedFilename()).toBe('trimo-e2e-a.mp4')
    await queue.getByText('Saved').waitFor()
    expect(
      await queue.getByRole('button', { name: 'Save trimo-e2e-b.mp4' }).count()
    ).toBe(1)
    console.log('ok: each compressed video saves on its own')
  }
)

await gpuFlow('a video in the batch can be cancelled alone', async (page) => {
  await openCompress(page)
  const noisy = await noisyVideo(page)
  await choose(
    page,
    () => page.getByRole('button', { name: 'Choose videos' }).click(),
    [
      { name: 'noisy.mp4', mimeType: 'video/mp4', buffer: noisy },
      {
        name: 'trimo-e2e-a.mp4',
        mimeType: 'video/mp4',
        buffer: Buffer.from(await Bun.file(fixture).arrayBuffer()),
      },
    ]
  )
  await page.getByRole('radio', { name: 'Size' }).click()
  await page.getByRole('button', { name: 'Compress', exact: true }).click()
  const queue = page.getByRole('list', { name: 'Videos to compress' })
  await queue.getByRole('progressbar', { name: 'noisy.mp4' }).waitFor()
  await queue.getByRole('button', { name: 'Cancel noisy.mp4' }).click()
  await queue.getByText('Cancelled').waitFor()
  await queue.getByRole('button', { name: 'Save trimo-e2e-a.mp4' }).waitFor()
  console.log('ok: cancelling one video lets the next one finish')

  await page.getByRole('button', { name: 'Compress', exact: true }).click()
  await queue.getByRole('progressbar', { name: 'noisy.mp4' }).waitFor()
  await page.getByRole('button', { name: 'Cancel all' }).click()
  await until(
    () => queue.getByText('Cancelled').count(),
    (count) => count === 2,
    'both videos are cancelled'
  )
  expect(await queue.getByRole('button', { name: /^Save / }).count()).toBe(0)
  console.log('ok: Cancel all stops the whole batch')
})
