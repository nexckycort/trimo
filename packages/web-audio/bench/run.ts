import { chromium } from 'playwright'
import { build, preview } from 'vite'

const configFile = 'bench/vite.config.ts'
const seconds = Number(process.env.TRIMO_AUDIO_BENCH_SECONDS ?? 30)
if (seconds < 1 || seconds > 30 || !Number.isInteger(seconds))
  throw new RangeError('Use 1–30 whole seconds')
await build({ configFile })
const server = await preview({
  configFile,
  preview: { host: '127.0.0.1', port: 0 },
})
try {
  const browser = await chromium.launch({
    args: ['--autoplay-policy=no-user-gesture-required'],
  })
  try {
    const url = server.resolvedUrls?.local[0]
    if (!url) throw new Error('Benchmark server did not expose a URL')
    const page = await browser.newPage()
    const errors: string[] = []
    page.on('pageerror', (error) => errors.push(error.message))
    await page.goto(new URL('bench/', url).href)
    console.log(JSON.stringify({ chromium: browser.version(), seconds }))
    const cases = [2, 8, 16].flatMap((sources) =>
      (['ts', 'wasm'] as const).map((mixer) => ({ mixer, sources, speed: 1 }))
    )
    for (const scenario of cases) {
      // oxlint-disable-next-line eslint/no-await-in-loop -- scenarios share a fixture and run in isolation
      const result = await page.evaluate(
        (args) =>
          window.runAudioBench(
            args.mixer,
            args.sources,
            args.seconds,
            args.speed
          ),
        { ...scenario, seconds }
      )
      if (errors.length) throw new Error(errors.join('\n'))
      console.log(JSON.stringify(result))
    }
    const stretched = await page.evaluate(() =>
      window.runAudioBench('ts', 1, 2, 2)
    )
    console.log(JSON.stringify(stretched))
    const stretch = await page.evaluate(() => window.stretchBenchmark())
    console.log(JSON.stringify({ stretch }))
  } finally {
    await browser.close()
  }
} finally {
  await new Promise<void>((resolve, reject) =>
    server.httpServer.close((error) => (error ? reject(error) : resolve()))
  )
}
