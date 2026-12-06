import { mkdtemp, rm } from 'node:fs/promises'
import { homedir } from 'node:os'
import { ALL_FORMATS, BufferSource, Input } from 'mediabunny'
import { chromium, type FileChooser, type Page } from 'playwright'
import { createServer } from 'vite'

const root = `${import.meta.dir}/..`
const fixture = `${root}/../mobile-e2e/fixtures/media/trimo-e2e-a.mp4`
const executablePath = process.env.TRIMO_CHROMIUM_PATH
const work = await mkdtemp(`${homedir()}/.cache/trimo-e2e-audio-`)
process.env.TMPDIR = work

const server = await createServer({
  root,
  logLevel: 'warn',
  server: { port: 0, strictPort: false },
})
await server.listen()
const browser = await chromium.launch({
  ...(executablePath ? { executablePath } : { channel: 'chrome' }),
  headless: true,
  args: [
    '--use-fake-device-for-media-stream',
    '--use-fake-ui-for-media-stream',
    '--enable-unsafe-webgpu',
    '--enable-features=Vulkan',
    '--use-angle=vulkan',
  ],
})

const clicksWav = (seconds: number, everySeconds: number) => {
  const rate = 48_000
  const frames = rate * seconds
  const bytes = new DataView(new ArrayBuffer(44 + frames * 2))
  const text = (offset: number, value: string) =>
    new TextEncoder()
      .encode(value)
      .forEach((byte, index) => bytes.setUint8(offset + index, byte))
  text(0, 'RIFF')
  bytes.setUint32(4, 36 + frames * 2, true)
  text(8, 'WAVEfmt ')
  bytes.setUint32(16, 16, true)
  bytes.setUint16(20, 1, true)
  bytes.setUint16(22, 1, true)
  bytes.setUint32(24, rate, true)
  bytes.setUint32(28, rate * 2, true)
  bytes.setUint16(32, 2, true)
  bytes.setUint16(34, 16, true)
  text(36, 'data')
  bytes.setUint32(40, frames * 2, true)
  const clickFrames = rate / 50
  Array.from({ length: frames }, (_, frame) => {
    const loud = frame % (rate * everySeconds) < clickFrames
    const sample = loud ? Math.sin(frame / 3) * 0.8 : 0
    bytes.setInt16(44 + frame * 2, Math.round(sample * 32_767), true)
  })
  return Buffer.from(bytes.buffer)
}

const project = (page: Page) =>
  page.evaluate(async () => {
    const { editorStore } = await import('/src/editor/editor-store.ts')
    const present = editorStore.state.history.present
    return {
      steps: editorStore.state.history.past.length,
      markers: present.markers.length,
      audio: present.audioClips.map((clip) => ({
        kind: present.assets[clip.assetId]?.kind,
        durationUs: clip.outUs - clip.inUs,
        fadeInUs: clip.fadeInUs,
        startUs: clip.startUs,
      })),
    }
  })

const expectProject = async (
  page: Page,
  check: (state: Awaited<ReturnType<typeof project>>) => boolean,
  what: string,
  timeoutMs = 10_000
) => {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    if (check(await project(page))) return console.log(`ok: ${what}`)
    await page.waitForTimeout(100)
  }
  throw new Error(`${what}: ${JSON.stringify(await project(page))}`)
}

const choose = async (
  page: Page,
  open: () => Promise<void>,
  files: Parameters<FileChooser['setFiles']>[0]
) => {
  const chooser = page.waitForEvent('filechooser')
  await open()
  await (await chooser).setFiles(files)
}

try {
  const context = await browser.newContext({
    locale: 'en-US',
    viewport: { width: 1366, height: 768 },
    permissions: ['microphone'],
  })
  const page = await context.newPage()
  const errors: Error[] = []
  page.on('pageerror', (error) => errors.push(error))
  await page.goto(server.resolvedUrls!.local[0])
  await page.getByRole('button', { name: 'New project' }).click()
  await page.waitForURL(/\/editor\//)
  await choose(
    page,
    () => page.getByRole('button', { name: 'Add media' }).click(),
    fixture
  )
  const tools = page.getByRole('region', { name: 'Tools' })
  const inspector = page.getByRole('complementary', { name: 'Inspector' })
  await tools.getByRole('button', { name: 'Edit' }).waitFor()

  await tools.getByRole('button', { name: 'Audio' }).click()
  await choose(
    page,
    () => tools.getByRole('button', { name: 'Music' }).click(),
    {
      name: 'clicks.wav',
      mimeType: 'audio/wav',
      buffer: clicksWav(4, 0.5),
    }
  )
  await expectProject(
    page,
    (state) => state.audio.length === 1 && state.audio[0]?.kind === 'audio',
    'Music adds an audio clip'
  )
  const added = await project(page)

  await tools.getByRole('button', { name: 'Fade', exact: true }).click()
  await inspector.getByRole('slider', { name: 'Fade in' }).press('End')
  await expectProject(
    page,
    (state) => (state.audio[0]?.fadeInUs ?? 0) > 0,
    'Fade in on the music clip'
  )
  await page.keyboard.press('Escape')
  await page.keyboard.press('Control+z')
  await expectProject(
    page,
    (state) => state.audio[0]?.fadeInUs === 0 && state.steps === added.steps,
    'Undo removes the fade'
  )
  await page.keyboard.press('Control+z')
  await expectProject(
    page,
    (state) => state.audio.length === 0,
    'Undo removes the music'
  )
  await page.keyboard.press('Control+Shift+z')
  await expectProject(page, (state) => state.audio.length === 1, 'Redo music')

  await page.keyboard.press('Escape')
  await page.keyboard.press('Escape')
  await tools.getByRole('button', { name: 'Audio' }).click()
  await tools.getByRole('button', { name: 'Beats' }).click()
  await inspector.getByRole('button', { name: 'Detect' }).click()
  await expectProject(
    page,
    (state) => state.markers >= 4,
    'Beat detection marks the clicks'
  )

  await tools.getByRole('button', { name: 'Record voice' }).click()
  await inspector.getByRole('button', { name: 'Record' }).click()
  const stop = inspector.getByRole('button', { name: 'Stop' })
  await stop.waitFor({ timeout: 15_000 })
  const level = inspector.getByRole('meter', { name: 'Microphone level' })
  const peak = await level.evaluate(
    (meter: HTMLMeterElement) =>
      new Promise<number>((resolve) => {
        let highest = 0
        const timer = setInterval(() => {
          highest = Math.max(highest, meter.value)
        }, 20)
        setTimeout(() => {
          clearInterval(timer)
          resolve(highest)
        }, 2_000)
      })
  )
  if (peak <= 0) throw new Error('the level meter never moved')
  await stop.click()
  await expectProject(
    page,
    (state) =>
      state.audio.length === 2 &&
      state.audio.some(
        (clip) => clip.durationUs >= 1_500_000 && clip.durationUs <= 3_000_000
      ),
    'Voice-over records about 2 s into project media',
    15_000
  )

  await page.goto(server.resolvedUrls!.local[0])
  await page.getByRole('link', { name: 'Compress video' }).click()
  await page.waitForURL(/\/compress/)
  await choose(
    page,
    () => page.getByRole('button', { name: 'Choose video' }).click(),
    fixture
  )
  await page.getByRole('radio', { name: 'Size' }).click()
  await page.getByRole('button', { name: 'Compress', exact: true }).click()
  await page.getByRole('button', { name: 'Save' }).waitFor({ timeout: 60_000 })
  await page.evaluate(() => {
    Reflect.deleteProperty(window, 'showSaveFilePicker')
  })
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Save' }).click()
  const saved = await download
  if (!saved.suggestedFilename().endsWith('-compressed.mp4'))
    throw new Error('unexpected download name')
  const bytes = await Bun.file(await saved.path()).arrayBuffer()
  const input = new Input({
    formats: ALL_FORMATS,
    source: new BufferSource(bytes),
  })
  const output = {
    bytes: bytes.byteLength,
    codec: (await input.getPrimaryVideoTrack())?.codec,
    seconds: await input.computeDuration(),
  }
  input.dispose()
  if (output.codec !== 'avc' || Math.abs(output.seconds - 4) > 0.2)
    throw new Error(`compressed output: ${JSON.stringify(output)}`)
  console.log(`ok: compressed and saved ${output.bytes} bytes of H.264`)
  if (
    (await page
      .getByRole('radio', { name: 'Size' })
      .getAttribute('aria-checked')) !== 'true'
  )
    throw new Error('the compress goal reset after the job')
  if (errors.length > 0) throw errors[0]
} finally {
  await browser.close()
  await server.close()
  await rm(work, { recursive: true, force: true })
}
