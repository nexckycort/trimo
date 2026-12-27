import assert from 'node:assert/strict'
import { mkdir, mkdtemp, rm } from 'node:fs/promises'
import { homedir } from 'node:os'
import { ALL_FORMATS, BlobSource, Input } from 'mediabunny'
import { chromium, type Page } from 'playwright'
import { preview } from 'vite'

const root = `${import.meta.dir}/..`
const cache = `${homedir()}/.cache`
await mkdir(cache, { recursive: true })
const work = await mkdtemp(`${cache}/trimo-smoke-`)
process.env.TMPDIR = work

const clip = `${work}/original.mp4`
const fps = 24
const duration = 6
const flags = [
  '--enable-unsafe-webgpu',
  '--use-gl=angle',
  '--use-angle=gl',
  '--enable-features=AcceleratedVideoDecodeLinuxGL,AcceleratedVideoEncoder,VaapiIgnoreDriverChecks',
]

try {
  await mkdir(`${work}/downloads`)
  const fixture = Bun.spawn(
    [
      'ffmpeg',
      '-hide_banner',
      '-loglevel',
      'error',
      '-threads',
      '1',
      '-f',
      'lavfi',
      '-i',
      'testsrc2=size=960x540:rate=60',
      '-f',
      'lavfi',
      '-i',
      'sine=frequency=440:sample_rate=48000',
      '-t',
      String(duration),
      '-c:v',
      'libx264',
      '-threads:v',
      '1',
      '-c:a',
      'aac',
      clip,
    ],
    { stderr: 'inherit' }
  )
  assert.equal(await fixture.exited, 0)
  const server = await preview({
    root,
    preview: { host: '127.0.0.1', port: 0 },
  })
  try {
    const browser = await chromium.launch({
      channel: 'chrome',
      headless: !process.argv.includes('--headed'),
      args: flags,
      downloadsPath: `${work}/downloads`,
    })
    try {
      const page = await browser.newPage({
        acceptDownloads: true,
        locale: 'en-US',
      })
      page.on('pageerror', (error) => console.error(error.message))
      await page.addInitScript(() => {
        Object.defineProperty(window, 'showSaveFilePicker', {
          configurable: true,
          value: async ({ suggestedName }: { suggestedName: string }) => {
            if (!navigator.userActivation.isActive)
              throw new Error('Save picker lost its user gesture')
            const storage = await navigator.storage.getDirectory()
            const directory = await storage.getDirectoryHandle('saved', {
              create: true,
            })
            return directory.getFileHandle(suggestedName, { create: true })
          },
        })
      })
      const url = server.resolvedUrls?.local[0]
      assert.ok(url)
      await page.goto(url)
      await page.getByRole('button', { name: 'New project' }).click()
      await page
        .locator('input[accept="video/*,image/*,audio/*"]')
        .setInputFiles(clip)
      await page.getByRole('button', { name: 'Add all', exact: true }).click()
      const trigger = page.getByRole('button', { name: 'Export', exact: true })
      const dialog = page.getByRole('dialog')
      const submit = dialog.getByRole('button', { name: 'Export', exact: true })
      const status = page.getByRole('region', { name: 'Export', exact: true })
      const aac = await page.evaluate(
        async () =>
          (
            await AudioEncoder.isConfigSupported({
              codec: 'mp4a.40.2',
              sampleRate: 48000,
              numberOfChannels: 2,
              bitrate: 128000,
            })
          ).supported
      )
      await trigger.click()
      const rate = dialog.getByLabel('Frame rate')
      await rate.locator('option[value="60"]').waitFor({ state: 'attached' })
      await rate.selectOption(String(fps))
      if (!aac) await dialog.getByText(/exports Opus audio/).waitFor()
      await submit.click()
      await status.locator('progress[value="100"]').waitFor({ timeout: 60_000 })
      await status.getByRole('button', { name: 'Save as…' }).click()
      await page.getByText('File saved', { exact: true }).waitFor()
      const saved = await page.evaluate(async () => {
        const storage = await navigator.storage.getDirectory()
        const directory = await storage.getDirectoryHandle('saved')
        const [handle] = await Array.fromAsync(directory.values())
        if (handle?.kind !== 'file') throw new Error('Saved MP4 missing')
        return Array.from(
          new Uint8Array(await (await handle.getFile()).arrayBuffer())
        )
      })
      await inspect(new Blob([Uint8Array.from(saved)]), aac ? 'aac' : 'opus')
      await emptyExports(page)

      await trigger.click()
      assert.equal(await rate.inputValue(), String(fps))
      await submit.click()
      await status
        .filter({
          has: page.locator('progress:not([value="0"]):not([value="100"])'),
        })
        .getByRole('button', { name: 'Cancel', exact: true })
        .click()
      await status.waitFor({ state: 'hidden' })
      await emptyExports(page)

      await page.evaluate(() => {
        Object.defineProperty(window, 'showSaveFilePicker', {
          value: undefined,
        })
      })
      await trigger.click()
      await submit.click()
      await status.locator('progress[value="100"]').waitFor({ timeout: 60_000 })
      await page.clock.install()
      const pending = page.waitForEvent('download')
      await status
        .getByRole('button', { name: 'Download', exact: true })
        .click()
      const download = await pending
      const target = `${work}/downloads/${download.suggestedFilename()}`
      await download.saveAs(target)
      await inspect(Bun.file(target), aac ? 'aac' : 'opus')
      await page.clock.fastForward(60_000)
      await emptyExports(page)
      console.log(
        `Verified streamed save and download: ${duration}s, ${fps * duration} frames, ${aac ? 'AAC' : 'Opus'}. Mid-export cancellation removed its temporary file.`
      )
    } finally {
      await browser.close()
    }
  } finally {
    await new Promise<void>((resolve) =>
      server.httpServer.close(() => resolve())
    )
  }
} finally {
  await rm(work, { recursive: true, force: true })
}

async function inspect(file: Blob, audioCodec: string) {
  const input = new Input({
    formats: ALL_FORMATS,
    source: new BlobSource(file),
  })
  try {
    const video = await input.getPrimaryVideoTrack()
    const audio = await input.getPrimaryAudioTrack()
    assert.equal(video?.codec, 'avc')
    assert.equal(audio?.codec, audioCodec)
    assert.equal((await video.computePacketStats()).packetCount, fps * duration)
    assert.equal(await video.computeDuration(), duration)
  } finally {
    input.dispose()
  }
}

async function emptyExports(page: Page) {
  await page.waitForFunction(async () => {
    const storage = await navigator.storage.getDirectory()
    const directory = await storage.getDirectoryHandle('exports')
    return (await directory.keys().next()).done
  })
}
