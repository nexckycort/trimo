import { readFile } from 'node:fs/promises'
import { chromium } from 'playwright'
import { build, createServer, preview } from 'vite'

const exportOnly = process.argv.includes('--export')
const flag = (name: string) =>
  process.argv.find((arg) => arg.startsWith(`--${name}=`))?.split('=')[1]
const config = {
  configFile: `${import.meta.dir}/vite.config.ts`,
  server: { port: 0 },
  preview: { port: 0 },
  build: { outDir: '../dist/export-bench', emptyOutDir: true },
}
if (exportOnly) await build(config)
const server = await (exportOnly ? preview(config) : createServer(config))
if ('listen' in server) await server.listen()
try {
  const useGl = process.argv.includes('--gl')
  const executablePath = process.env.TRIMO_CHROMIUM_PATH
  const browser = await chromium.launch({
    ...(executablePath ? { executablePath } : { channel: 'chromium' }),
    headless: !process.argv.includes('--headed'),
    args: [
      '--enable-unsafe-webgpu',
      `--enable-features=${useGl ? '' : 'Vulkan,'}AcceleratedVideoDecodeLinuxGL,AcceleratedVideoEncoder,VaapiIgnoreDriverChecks`,
      ...(useGl
        ? ['--use-gl=angle', '--use-angle=gl']
        : ['--use-angle=vulkan']),
      '--enable-blink-features=ForceEagerMeasureMemory',
      '--autoplay-policy=no-user-gesture-required',
    ],
  })
  try {
    const page = await browser.newPage({
      viewport: { width: 1100, height: 720 },
    })
    page.on('console', (message) => {
      if (message.type() === 'error' || message.type() === 'warning')
        console.error(message.text())
    })
    page.on('pageerror', (error) => console.error(error.message))
    const session = await browser.newBrowserCDPSession()
    const readPss = async () => {
      if (process.platform !== 'linux') return null
      const processes = await session.send('SystemInfo.getProcessInfo')
      const kb = await Promise.all(
        processes.processInfo.map(async ({ id }) => {
          const rollup = await readFile(
            `/proc/${id}/smaps_rollup`,
            'utf8'
          ).catch(() => '')
          return Number(/^Pss:\s+(\d+) kB$/m.exec(rollup)?.[1] ?? 0)
        })
      )
      return kb.reduce((sum, value) => sum + value, 0) || null
    }
    await page.exposeFunction('sampleBrowserMemory', async () => {
      const pss = await readPss()
      return pss && pss * 1024
    })
    if (process.argv.includes('--gpu-crash'))
      await page.exposeFunction('crashGpu', async () => {
        const crasher = await browser.newPage()
        await crasher.goto('chrome://gpucrash').catch(() => undefined)
        await crasher.close()
        await page.bringToFront()
      })
    await page.goto(server.resolvedUrls!.local[0]!)
    await page.waitForFunction(() => typeof window.runBenchmark === 'function')
    await runPage()

    async function runPage() {
      if (exportOnly) {
        const baselinePssKiB = await readPss()
        let peakPssKiB = baselinePssKiB
        const sample = setInterval(() => {
          void readPss().then(
            (pss) => {
              if (pss !== null) peakPssKiB = Math.max(peakPssKiB ?? 0, pss)
            },
            () => {}
          )
        }, 500)
        const video = await page
          .evaluate(() => window.runExportBenchmark())
          .finally(() => clearInterval(sample))
        const audio = await page.evaluate(() => window.checkAudioExport())
        console.log(
          JSON.stringify(
            {
              chromium: browser.version(),
              baselinePssKiB,
              peakPssKiB,
              video,
              audio,
            },
            null,
            2
          )
        )
        return
      }
      const results = await page.evaluate(
        (options) => window.runBenchmark(options),
        {
          referenceProxies: process.argv.includes('--reference-proxies'),
          only: flag('only'),
        }
      )
      console.log(
        JSON.stringify({ chromium: browser.version(), ...results }, null, 2)
      )
      if (
        Object.values(results.cases).some(
          (result) =>
            typeof result === 'object' && !!result && 'error' in result
        )
      )
        process.exitCode = 1
    }
  } finally {
    await browser.close()
  }
} finally {
  await server.close()
}
