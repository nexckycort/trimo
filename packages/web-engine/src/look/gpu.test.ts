import { expect, test } from 'bun:test'
import { createServer } from 'vite'
import { gpuAdapter, launchGpuChromium } from '../gpu.test-support.ts'

test.skipIf(!process.env.TRIMO_LOOK_GPU)(
  'Chromium WebGPU look goldens',
  async () => {
    const server = await createServer({
      configFile: false,
      root: import.meta.dir,
      server: { host: '127.0.0.1', port: 0, hmr: false },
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
      const browser = await launchGpuChromium(!process.env.TRIMO_LOOK_HEADED)
      try {
        const page = await browser.newPage()
        page.on('console', (message) => {
          if (message.type() === 'warning' || message.type() === 'error')
            console.error(message.text())
        })
        await page.goto(new URL('/fixture', server.resolvedUrls!.local[0]).href)
        const adapter = await gpuAdapter(page)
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
