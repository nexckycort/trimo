import { copyFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { chromium } from 'playwright'
import { build, preview } from 'vite'
import { derivedFixtures } from './derived-fixtures.ts'

const bench = import.meta.dirname
const fixtures = resolve(bench, '../../../scripts/bench/fixtures/derived')
const outDir = resolve(fixtures, 'site')
const configFile = resolve(bench, 'vite.config.ts')
await derivedFixtures(fixtures)
await build({
  configFile,
  publicDir: false,
  build: {
    outDir,
    emptyOutDir: true,
    rollupOptions: { input: resolve(bench, 'derived.html') },
  },
})
await Promise.all(
  ['person.mp4', 'person-portrait-long.mp4', 'portrait.jpg'].map((name) =>
    copyFile(resolve(fixtures, name), resolve(outDir, name))
  )
)
const server = await preview({
  configFile,
  build: { outDir },
  preview: { port: 0 },
})
try {
  const useGl = process.argv.includes('--gl')
  const executablePath = process.env.TRIMO_CHROMIUM_PATH
  const browser = await chromium.launch({
    ...(executablePath ? { executablePath } : { channel: 'chromium' }),
    headless: !process.argv.includes('--headed'),
    args: [
      '--disable-dev-shm-usage',
      '--enable-unsafe-webgpu',
      `--enable-features=${useGl ? '' : 'Vulkan,'}AcceleratedVideoDecodeLinuxGL,AcceleratedVideoEncoder,VaapiIgnoreDriverChecks`,
      ...(useGl
        ? ['--use-gl=angle', '--use-angle=gl']
        : ['--use-angle=vulkan']),
    ],
  })
  try {
    const page = await browser.newPage()
    page.on('console', (message) => {
      if (message.type() === 'error' || message.type() === 'warning')
        console.error(message.text())
    })
    page.on('pageerror', (error) => console.error(error.message))
    await page.goto(new URL('derived.html', server.resolvedUrls!.local[0]).href)
    const results = await page.evaluate(async () => {
      const benchmark = window as Window & {
        runDerivedBenchmark?: () => Promise<unknown>
      }
      if (!benchmark.runDerivedBenchmark)
        throw new Error('Benchmark module failed to load')
      return benchmark.runDerivedBenchmark()
    })
    console.log(JSON.stringify({ chrome: browser.version(), results }, null, 2))
  } finally {
    await browser.close()
  }
} finally {
  await new Promise<void>((done) => server.httpServer.close(() => done()))
}
