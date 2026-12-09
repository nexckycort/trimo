import { mkdir } from 'node:fs/promises'
import { layoutClips, projectEndUs } from '@trimo/core'
import { themes } from '@trimo/theme'
import { chromium } from 'playwright'
import { serve } from '../e2e/support/server'
import { readPlan } from './assemble-plan'
import { assembleSteps } from './assemble-steps'
import { height, root, width, work } from './config'
import { installProbe } from './probe'

const display = process.env.TRIMO_DEMO_DISPLAY
const planPath = process.argv.find((arg) => arg.endsWith('.json'))
if (!display || !planPath)
  throw new Error(
    'Usage: TRIMO_DEMO_DISPLAY=:2 bun demo/assemble.ts [--build] [--no-export] plan.json'
  )
const plan = await readPlan(planPath)
const exact = (name: string) => ({ name, exact: true })

const dist = process.env.TRIMO_DEMO_DIST ?? `${work}/duo-trimo/dist`
if (process.argv.includes('--build')) {
  await Bun.$`bun run build --outDir ${dist} --emptyOutDir --logLevel warn`
    .cwd(root)
    .env({ ...process.env, VITE_E2E: 'true' })
}
await mkdir(plan.out.shots, { recursive: true })
const server = await serve(dist)
const browser = await chromium.launch({
  executablePath: process.env.TRIMO_CHROME ?? '/usr/bin/google-chrome-stable',
  headless: false,
  env: { ...process.env, DISPLAY: display },
  args: [
    '--ozone-platform=x11',
    '--kiosk',
    '--enable-unsafe-webgpu',
    '--enable-features=Vulkan',
    '--disable-accelerated-2d-canvas',
    '--use-angle=vulkan',
    `--window-size=${width},${height}`,
  ],
})
const context = await browser.newContext({
  locale: 'es-CO',
  colorScheme: 'dark',
  viewport: null,
  acceptDownloads: true,
})
const page = await context.newPage()
page.setDefaultTimeout(15_000)
await page.addInitScript(installProbe, themes.dark)
const errors: string[] = []
page.on('pageerror', (error) => errors.push(error.message))
page.on('console', (message) => {
  if (message.type() === 'error') errors.push(message.text())
})

const startRecording = async () => {
  const x11 = { ...process.env, DISPLAY: display }
  const clients = await Bun.$`xprop -root _NET_CLIENT_LIST`.env(x11).text()
  const windows = await Promise.all(
    [...clients.matchAll(/0x[\da-f]+/g)].map(async ([id]) => ({
      id,
      title: await Bun.$`xprop -id ${id} WM_NAME`.env(x11).text(),
    }))
  )
  const chrome = windows.find((candidate) => candidate.title.includes('Trimo'))
  if (!chrome) throw new Error('The Chrome window has no X11 ID')
  return Bun.spawn(
    [
      'ffmpeg',
      '-nostdin',
      '-y',
      '-nostats',
      '-f',
      'x11grab',
      '-framerate',
      '30',
      '-draw_mouse',
      '0',
      '-window_id',
      String(Number(chrome.id)),
      '-i',
      display,
      '-an',
      '-vf',
      'pad=ceil(iw/2)*2:ceil(ih/2)*2',
      '-c:v',
      'libx264',
      '-preset',
      'ultrafast',
      '-threads',
      '2',
      '-crf',
      '20',
      '-pix_fmt',
      'yuv420p',
      `${plan.out.shots}/assembly.mkv`,
    ],
    {
      stdout: 'ignore',
      stderr: Bun.file(`${plan.out.shots}/assembly-ffmpeg.log`),
    }
  )
}
const capture: { recording?: ReturnType<typeof Bun.spawn> } = {}
const shot = async (name: string) => {
  await Bun.sleep(400)
  await page.screenshot({ path: `${plan.out.shots}/${name}.png` })
  console.log(name)
}

try {
  await page.goto(server.url.href)
  const tab = await context.newCDPSession(page)
  const target = await tab.send('Browser.getWindowForTarget')
  await tab.send('Browser.setWindowBounds', {
    windowId: target.windowId,
    bounds: { windowState: 'fullscreen' },
  })
  await page.waitForFunction(
    ([w, h]) => innerWidth === w && innerHeight === h,
    [width, height]
  )
  capture.recording = await startRecording()
  await page.waitForFunction(
    () => typeof window.trimoDemo?.readyMs === 'number',
    undefined,
    { polling: 100 }
  )
  const gpu = await page.evaluate(async () => {
    const adapter = await navigator.gpu?.requestAdapter()
    return adapter && !adapter.info.isFallbackAdapter && crossOriginIsolated
  })
  if (!gpu)
    throw new Error('A hardware WebGPU adapter and COOP/COEP are required')
  const steps = assembleSteps(page, shot)
  await steps.importClips(plan)
  await steps.canvas(plan)
  await steps.trimOnBeat(plan)
  await steps.transitions(plan)
  await steps.music(plan)
  await steps.overlays(plan)
  await steps.texts(plan)
  const final = await steps.project()
  const report = {
    endSeconds: projectEndUs(final) / 1e6,
    canvas: final.canvas,
    clips: layoutClips(final.clips).map((clip) => [
      clip.startUs / 1e6,
      clip.endUs / 1e6,
    ]),
    texts: final.texts.map((text) => [
      text.text,
      text.startUs / 1e6,
      text.endUs / 1e6,
      text.size,
      text.x,
      text.y,
    ]),
    overlays: final.overlays.map((overlay) => [
      overlay.startUs / 1e6,
      overlay.transform,
    ]),
    audio: final.audioClips.map((clip) => [
      clip.startUs / 1e6,
      clip.inUs / 1e6,
      clip.outUs / 1e6,
    ]),
  }
  await Bun.write(
    `${plan.out.shots}/project-report.json`,
    JSON.stringify(report, null, 2)
  )
  if (Math.abs(report.endSeconds - plan.total) > 0.02)
    throw new Error(
      `The timeline lasts ${report.endSeconds}s instead of ${plan.total}s`
    )
  const preview = page.getByRole('region', exact('Vista previa'))
  for (const [index, text] of plan.texts.entries()) {
    await steps.seek(Math.min(text.end - 0.1, text.start + 0.8))
    await Bun.sleep(500)
    await preview.screenshot({
      path: `${plan.out.shots}/preview-${String(index + 1).padStart(2, '0')}.png`,
    })
  }
  await steps.seek(0)
  await page.keyboard.press('Space')
  await Bun.sleep(Math.min(plan.total, 8) * 1000)
  await page.keyboard.press('Space')

  if (!process.argv.includes('--no-export')) {
    await steps.press(page.getByRole('button', exact('Exportar')))
    const dialog = page.getByRole('dialog')
    await dialog
      .getByLabel('Resolución')
      .selectOption({ label: plan.export.resolution })
    const rates = await dialog
      .getByLabel('Fotogramas')
      .locator('option')
      .allTextContents()
    await dialog.getByLabel('Fotogramas').selectOption({
      label: rates.includes(plan.export.fps) ? plan.export.fps : '30 fps',
    })
    await dialog
      .getByLabel('Calidad')
      .selectOption({ label: plan.export.quality })
    await dialog.getByLabel('Códec').selectOption({ label: plan.export.codec })
    await shot('export-settings')
    await steps.press(dialog.getByRole('button', exact('Exportar')))
    await dialog.waitFor({ state: 'hidden' })
    const status = page.getByRole('region', exact('Exportar'))
    const completed = status.getByText(
      'Exportación completa',
      exact('Exportación completa')
    )
    const rejected = page.getByText(
      'No se pudo exportar',
      exact('No se pudo exportar')
    )
    await completed.or(rejected).waitFor({ timeout: 1_200_000 })
    if (await rejected.isVisible())
      throw new Error('Trimo reported: No se pudo exportar')
    await shot('export-done')
    const download = page.waitForEvent('download')
    await status.getByRole('button', exact('Descargar')).click()
    await (await download).saveAs(plan.out.video)
    console.log(`video: ${plan.out.video}`)
  }

  await steps.press(page.getByRole('link', exact('Volver a mis videos')))
  await page.getByRole('button', exact('Nuevo proyecto')).waitFor()
  const current = await page
    .locator('[aria-label^="Más opciones de "]')
    .first()
    .getAttribute('aria-label')
  await steps.press(page.getByRole('button', exact(current ?? '')))
  await steps.press(page.getByRole('menuitem', exact('Cambiar nombre')))
  const name = page.getByRole('dialog').getByRole('textbox')
  await name.fill(plan.name)
  await name.press('Enter')
  await steps.press(
    page.getByRole('button', exact(`Más opciones de ${plan.name}`))
  )
  const archive = page.waitForEvent('download', { timeout: 300_000 })
  await steps.press(page.getByRole('menuitem', exact('Exportar proyecto…')))
  await (await archive).saveAs(plan.out.project)
  await shot('home')
  console.log(`project: ${plan.out.project}`)
} catch (error) {
  await page
    .screenshot({ path: `${plan.out.shots}/failure.png` })
    .catch(() => undefined)
  throw error
} finally {
  if (capture.recording?.exitCode === null) capture.recording.kill('SIGINT')
  await capture.recording?.exited
  await Bun.write(
    `${plan.out.shots}/errors.json`,
    JSON.stringify(errors, null, 2)
  )
  await browser.close()
  await server.stop(true)
}
