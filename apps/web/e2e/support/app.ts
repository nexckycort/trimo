import { test } from 'bun:test'
import { mkdtemp, rm } from 'node:fs/promises'
import { homedir } from 'node:os'
import type { Project } from '@trimo/core'
import {
  chromium,
  type Browser,
  type BrowserContextOptions,
  type FileChooser,
  type Page,
} from 'playwright'
import type { e2eHandle } from '../../src/e2e-handle'
import { results, webDist } from './paths'
import { serve } from './server'

export { media, root, webDist } from './paths'

declare global {
  interface Window {
    trimo: typeof e2eHandle
  }
}

const app = {
  browser: null as Browser | null,
  gpuBrowser: null as Browser | null,
  origin: '',
  stopServer: () => Promise.resolve(),
  work: '',
}

const launch = async (args: string[]) => {
  if (!app.work) {
    app.work = await mkdtemp(`${homedir()}/.cache/trimo-e2e-`)
    process.env.TMPDIR = app.work
  }
  const executablePath = process.env.TRIMO_CHROMIUM_PATH
  return chromium.launch({
    ...(executablePath ? { executablePath } : { channel: 'chrome' }),
    headless: !process.env.TRIMO_E2E_HEADED,
    // Since Chrome 159 headless gets no WebGL without it, and MediaPipe's segmenter needs WebGL.
    args: ['--enable-unsafe-swiftshader', ...args],
  })
}

export const startApp = async () => {
  const server = await serve(webDist)
  app.origin = server.url.href
  app.stopServer = () => server.stop(true)
  app.browser = await launch([
    '--use-fake-device-for-media-stream',
    '--use-fake-ui-for-media-stream',
    '--enable-unsafe-webgpu',
  ])
}

export const stopApp = async () => {
  await app.browser?.close()
  await app.gpuBrowser?.close()
  await app.stopServer()
  if (app.work) await rm(app.work, { recursive: true, force: true })
  app.browser = null
  app.gpuBrowser = null
  app.work = ''
  gpu.missing = null
}

type FlowOptions = {
  timeoutMs?: number
  context?: BrowserContextOptions
  gpu?: boolean
}

export const flow = (
  name: string,
  run: (page: Page) => Promise<void>,
  options: FlowOptions = {}
) =>
  test(
    name,
    async () => {
      const browser = options.gpu ? app.gpuBrowser : app.browser
      if (!browser) throw new Error('The e2e preload did not start')
      const context = await browser.newContext({
        locale: 'en-US',
        viewport: { width: 1366, height: 768 },
        acceptDownloads: true,
        baseURL: app.origin,
        ...options.context,
      })
      if (!options.gpu) await context.addInitScript(retryMissingAdapter)
      await context.tracing.start({ screenshots: true, snapshots: true })
      const page = await context.newPage()
      if (process.env.TRIMO_DEBUG)
        page.on('console', (message) =>
          console.log(`[page:${message.type()}]`, message.text().slice(0, 200))
        )
      const errors: Error[] = []
      page.on('pageerror', (error) => errors.push(error))
      const failure = await run(page).then(
        () => errors[0] ?? null,
        (error: unknown) => error
      )
      if (failure) {
        const folder = `${results}/${name.replaceAll(/\W+/g, '-')}`
        await page
          .screenshot({ path: `${folder}/failure.png` })
          .catch(() => undefined)
        await context.tracing.stop({ path: `${folder}/trace.zip` })
      }
      await context.close()
      if (failure) throw failure
    },
    options.timeoutMs ?? 90_000
  )

const retryMissingAdapter = () => {
  if (!('gpu' in navigator)) return
  const request = navigator.gpu.requestAdapter.bind(navigator.gpu)
  const attempt = async (
    options: GPURequestAdapterOptions | undefined,
    left: number
  ): Promise<GPUAdapter | null> => {
    const adapter = await request(options)
    if (adapter || left === 0) return adapter
    await new Promise((resolve) => setTimeout(resolve, 250))
    return attempt(options, left - 1)
  }
  navigator.gpu.requestAdapter = (options) => attempt(options, 10)
}

export const gpuFlow = async (
  name: string,
  run: (page: Page) => Promise<void>,
  options: FlowOptions = {}
) => {
  gpu.missing ??= missingGpu()
  const missing = await gpu.missing
  if (!missing) return flow(name, run, { ...options, gpu: true })
  console.log(`skip: ${name}: ${missing}`)
  return test.skip(`${name} (${missing})`, () => undefined)
}

const gpu = { missing: null as Promise<string | null> | null }

const missingGpu = async () => {
  const software = process.env.TRIMO_E2E_SOFTWARE_GPU === '1'
  app.gpuBrowser ??= await launch(
    software
      ? ['--enable-unsafe-webgpu']
      : ['--enable-features=Vulkan', '--use-angle=vulkan']
  )
  const probe = Bun.serve({
    hostname: '127.0.0.1',
    port: 0,
    fetch: () => new Response('', { headers: { 'Content-Type': 'text/html' } }),
  })
  const page = await app.gpuBrowser.newPage()
  await page.goto(`${probe.url}`)
  const adapter = await page.evaluate(async () => {
    const found = await navigator.gpu.requestAdapter()
    return (
      found && {
        architecture: found.info.architecture,
        fallback: found.info.isFallbackAdapter,
      }
    )
  })
  await page.close()
  await probe.stop(true)
  if (!adapter) return 'no WebGPU adapter on this machine'
  if (adapter.fallback && !software)
    return `only the ${adapter.architecture || 'software'} fallback adapter, which loses the device on the first frame`
  return null
}

export const openApp = async (page: Page, path = '/') => {
  await page.goto(path)
  await page.waitForFunction(() => 'trimo' in window)
}

export const openEditor = async (page: Page) => {
  await openApp(page)
  await page.getByRole('button', { name: 'New project' }).click()
  await page.waitForURL(/\/editor\//)
}

export const deleteProjectFromHome = async (page: Page, name: string) => {
  await page.getByRole('link', { name: 'Back to my videos' }).click()
  await page.getByRole('button', { name: `More options for ${name}` }).click()
  await page.getByRole('menuitem', { name: 'Delete' }).click()
  await page
    .getByRole('alertdialog')
    .getByRole('button', { name: 'Delete' })
    .click()
  await page
    .getByRole('link', { name: `Open ${name}` })
    .waitFor({ state: 'detached' })
}

export const savedSession = (page: Page) =>
  page.evaluate(() =>
    window.trimo
      .savedView(window.trimo.editorStore.state.history.present.id)
      .catch(() => null)
  )

export const toolsHome = (page: Page) => {
  const back = page
    .getByRole('region', { name: 'Tools' })
    .getByRole('button', { name: 'Back', exact: true })
  return until(
    async () => {
      if (await back.isVisible()) await back.click()
      return back.isVisible()
    },
    (visible) => !visible,
    'the tools are back at the root'
  )
}

export const choose = async (
  page: Page,
  open: () => Promise<void>,
  files: Parameters<FileChooser['setFiles']>[0]
) => {
  const chooser = page.waitForEvent('filechooser')
  await open()
  await (await chooser).setFiles(files)
}

// Imports land in the media bin; tests that want clips use the strip's Add all.
export const chooseAdded = async (
  page: Page,
  open: () => Promise<void>,
  files: Parameters<FileChooser['setFiles']>[0]
) => {
  await choose(page, open, files)
  await page.getByRole('button', { name: 'Add all' }).click()
}

export const openEditorWith = async (
  page: Page,
  files: Parameters<FileChooser['setFiles']>[0]
) => {
  await openEditor(page)
  await chooseAdded(
    page,
    () => page.getByRole('button', { name: 'Add media' }).click(),
    files
  )
}

export const savedProject = (page: Page) =>
  page.evaluate(async () => {
    const saved = await window.trimo.loadProject(
      window.trimo.editorStore.state.history.present.id
    )
    return saved._tag === 'Ok' ? saved.project : null
  })

export const reloadWithImportedFont = async (page: Page) => {
  await until(
    async () => (await savedProject(page))?.texts[0]?.font,
    (font) => font?.startsWith('imported-'),
    'the imported font is saved'
  )
  await page.reload()
  await page.waitForFunction(() => 'trimo' in window)
}

export const project = (page: Page) =>
  page.evaluate((): Project => window.trimo.editorStore.state.history.present)

export const history = (page: Page) =>
  page.evaluate(() => ({
    steps: window.trimo.editorStore.state.history.past.length,
    redo: window.trimo.editorStore.state.history.future.length,
    drafting: window.trimo.editorStore.state.draft !== null,
  }))

export const holdMediaJobs = async (page: Page) => {
  await page.evaluate(
    () =>
      new Promise<void>((held) => {
        void navigator.locks.request(
          'trimo-media-job',
          () =>
            new Promise((release) => {
              Reflect.set(window, 'releaseMediaJobs', release)
              held()
            })
        )
      })
  )
  return () => page.evaluate(() => Reflect.get(window, 'releaseMediaJobs')?.())
}

export const movePlayhead = (page: Page, timeUs: number) =>
  page.evaluate((us) => window.trimo.movePlayhead(us), timeUs)

export const until = async <T>(
  read: () => Promise<T>,
  check: (value: T) => unknown,
  what: string,
  timeoutMs = 10_000
) => {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    const settled = await read().then((value) => ({ value }), whileReplaced)
    if (settled && check(settled.value)) {
      console.log(`ok: ${what}`)
      return settled.value
    }
    await Bun.sleep(50)
  }
  throw new Error(`${what}: ${JSON.stringify(await read())}`)
}

const whileReplaced = (error: unknown) => {
  if (/NotFoundError|NotReadableError/.test(String(error))) return null
  throw error
}

export const expectProject = (
  page: Page,
  check: (current: Project) => unknown,
  what: string,
  timeoutMs?: number
) => until(() => project(page), check, what, timeoutMs)

export const previewLuma = async (page: Page) => {
  const area = (await page
    .getByRole('region', { name: 'Preview' })
    .locator('canvas:not([role="img"])')
    .first()
    .boundingBox())!
  const shot = await page.screenshot({
    clip: {
      x: area.x + area.width * 0.2,
      y: area.y + area.height * 0.2,
      width: area.width * 0.6,
      height: area.height * 0.6,
    },
  })
  return page.evaluate(async (base64) => {
    const bitmap = await createImageBitmap(
      await (await fetch(`data:image/png;base64,${base64}`)).blob()
    )
    const context = new OffscreenCanvas(bitmap.width, bitmap.height).getContext(
      '2d',
      { willReadFrequently: true }
    )!
    context.drawImage(bitmap, 0, 0)
    const pixels = context.getImageData(0, 0, bitmap.width, bitmap.height).data
    const sum = pixels.reduce(
      (total, value, index) => (index % 4 === 3 ? total : total + value),
      0
    )
    return sum / ((pixels.length / 4) * 3)
  }, shot.toString('base64'))
}
