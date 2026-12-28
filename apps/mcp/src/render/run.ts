import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdtemp, rename, rm, stat } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, extname, join } from 'node:path'
import type { ExportReport } from '@trimo/agent'
import { publishExclusive } from '../publish.js'
import { parseRenderConfig, renderHelp } from './config.js'
import { startRenderServer } from './local-server.js'

export const runHeadlessRender = async (args: string[]) => {
  if (args.includes('--help')) {
    process.stdout.write(renderHelp)
    return
  }
  const config = await parseRenderConfig(args)
  if (!config.overwrite && (await stat(config.output).catch(() => null)))
    throw new Error(`Output already exists: ${config.output}`)
  const work = await mkdtemp(join(dirname(config.output), '.trimo-render-'))
  try {
    const report = await renderInChromium(config, join(work, 'output.part'))
    if (extname(config.output).toLowerCase() !== `.${report.container}`)
      throw new Error(
        `Chromium produced ${report.container}; use an output path ending in .${report.container}`
      )
    const staged = join(work, 'output.part')
    if ((await stat(staged)).size !== report.sizeBytes)
      throw new Error('The received export size differs from the render report')
    if (config.overwrite) await rename(staged, config.output)
    else await publishExclusive(staged, config.output)
    process.stdout.write(`${JSON.stringify({ path: config.output, report })}\n`)
  } finally {
    await rm(work, { recursive: true, force: true })
  }
}

const renderInChromium = async (
  config: Awaited<ReturnType<typeof parseRenderConfig>>,
  staging: string
) => {
  const profile = await mkdtemp(join(tmpdir(), 'trimo-chromium-'))
  const settle = {
    resolve: (_report: typeof ExportReport.Type) => {},
    reject: (_error: Error) => {},
  }
  const result = new Promise<typeof ExportReport.Type>((resolve, reject) => {
    settle.resolve = resolve
    settle.reject = reject
  })
  const controller = new AbortController()
  const interrupt = () => controller.abort(new Error('Render cancelled'))
  const timer = setTimeout(
    () => controller.abort(new Error('Headless Chromium render timed out')),
    config.timeoutSeconds * 1000
  )
  process.once('SIGINT', interrupt)
  process.once('SIGTERM', interrupt)
  let stage = ''
  try {
    const server = await startRenderServer({
      dist: config.dist,
      manifest: {
        version: 1,
        archive: config.archive,
        inputs: config.inputs.map(({ name, mime }) => ({ name, mime })),
        settings: config.settings,
      },
      files: config.inputs.map((input) => input.path),
      staging,
      event: (event) => {
        if (event.type === 'error') settle.reject(new Error(event.message))
        else if (event.type === 'complete') settle.resolve(event.report)
        else if (event.stage !== stage) {
          stage = event.stage
          process.stderr.write(`Render: ${stage}\n`)
        }
      },
    })
    const browser = spawn(
      config.browser,
      [
        '--headless',
        '--no-first-run',
        '--no-default-browser-check',
        '--disable-background-networking',
        '--enable-unsafe-webgpu',
        ...(process.platform === 'linux'
          ? ['--enable-features=Vulkan', '--use-angle=vulkan']
          : []),
        `--user-data-dir=${profile}`,
        server.url,
      ],
      { stdio: ['ignore', 'ignore', 'pipe'] }
    )
    let diagnostics = ''
    browser.stderr.on('data', (chunk: Buffer) => {
      diagnostics = (diagnostics + chunk.toString()).slice(-4000)
    })
    const exited = once(browser, 'close')
    // On macOS, Chrome's updater inherits stderr and can hold 'close' back for a minute after Chrome exits.
    browser.once('exit', () => {
      setTimeout(() => browser.stderr.destroy(), 1_000).unref()
    })
    const aborted = new Promise<never>((_resolve, reject) => {
      if (controller.signal.aborted) reject(controller.signal.reason)
      else
        controller.signal.addEventListener(
          'abort',
          () => reject(controller.signal.reason),
          { once: true }
        )
    })
    try {
      return await Promise.race([
        result,
        aborted,
        exited.then(([code]) => {
          throw new Error(
            `Chromium exited before rendering (${code}). ${diagnostics.replaceAll(server.url, 'local rendering page').trim()}`
          )
        }),
      ])
    } finally {
      browser.kill()
      await server.close()
      const force = setTimeout(() => browser.kill('SIGKILL'), 5_000)
      await exited.catch(() => undefined)
      clearTimeout(force)
    }
  } finally {
    clearTimeout(timer)
    process.removeListener('SIGINT', interrupt)
    process.removeListener('SIGTERM', interrupt)
    await rm(profile, { recursive: true, force: true, maxRetries: 3 })
  }
}
