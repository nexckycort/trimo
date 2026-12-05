import { chromium } from 'playwright'
import { createServer } from 'vite'

const server = await createServer({
  configFile: `${import.meta.dir}/vite.config.ts`,
  server: { port: 0 },
})
await server.listen()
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
    await page.goto(server.resolvedUrls!.local[0]!)
    await page.waitForFunction(() => typeof window.runBenchmark === 'function')
    const results = await page.evaluate(
      (references) => window.runBenchmark(references),
      process.argv.includes('--reference-proxies')
    )
    console.log(
      JSON.stringify({ chromium: browser.version(), ...results }, null, 2)
    )
    if (Object.values(results.cases).some((result) => 'error' in result))
      process.exitCode = 1
  } finally {
    await browser.close()
  }
} finally {
  await server.close()
}
