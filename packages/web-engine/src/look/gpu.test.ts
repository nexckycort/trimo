import { expect, test } from 'bun:test'
import { chromium } from 'playwright'
import { createServer } from 'vite'

test.skipIf(!process.env.TRIMO_LOOK_GPU)(
  'Chromium WebGPU look goldens',
  async () => {
    const server = await createServer({
      configFile: false,
      root: import.meta.dir,
      server: { host: '127.0.0.1', port: 0 },
      plugins: [
        {
          name: 'look-goldens',
          configureServer(vite) {
            vite.middlewares.use('/fixture', (_request, response) => {
              response.setHeader('Content-Type', 'text/html')
              response.end(
                '<!doctype html><title>Trimo look goldens</title><link rel="icon" href="data:,">'
              )
            })
          },
        },
      ],
    })
    try {
      await server.listen()
      const executablePath = process.env.TRIMO_CHROMIUM_PATH
      const browser = await chromium.launch({
        ...(executablePath ? { executablePath } : { channel: 'chromium' }),
        headless: !process.env.TRIMO_LOOK_HEADED,
        args: [
          '--enable-unsafe-webgpu',
          '--enable-features=Vulkan',
          '--use-angle=vulkan',
        ],
      })
      try {
        const page = await browser.newPage()
        page.on('console', (message) => {
          if (message.type() === 'warning' || message.type() === 'error')
            console.error(message.text())
        })
        await page.goto(new URL('/fixture', server.resolvedUrls!.local[0]).href)
        const adapter = await page.evaluate(async () => {
          const gpu = await navigator.gpu?.requestAdapter()
          if (!gpu) throw new Error('No WebGPU adapter')
          return {
            vendor: gpu.info.vendor,
            architecture: gpu.info.architecture,
            isFallbackAdapter: gpu.info.isFallbackAdapter,
          }
        })
        console.log(browser.version(), adapter)
        expect(adapter.isFallbackAdapter).toBe(false)
        expect(
          await page.evaluate(async () => {
            const fixture = new URL('/gpu-fixtures.ts', location.href)
            const { compareLookGoldens } = await import(fixture.href)
            return await compareLookGoldens()
          })
        ).toEqual([])
        if (process.env.TRIMO_LOOK_BENCH) {
          const results: unknown = await page.evaluate(async () => {
            const fixture = new URL('/gpu-benchmark.ts', location.href)
            const { benchmarkLookPasses } = await import(fixture.href)
            return await benchmarkLookPasses()
          })
          console.log(browser.version(), JSON.stringify(results, null, 2))
        }
      } finally {
        await browser.close()
      }
    } finally {
      await server.close()
    }
  },
  60_000
)
