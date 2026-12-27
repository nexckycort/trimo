import { afterAll, beforeAll, expect, test } from 'bun:test'
import { mkdir } from 'node:fs/promises'
import { type Browser, type Page } from 'playwright'
import { createServer, type ViteDevServer } from 'vite'
import { gpuAdapter, launchGpuChromium } from '../src/gpu.test-support.ts'
import { GOLDEN_CASES } from './cases.ts'

const MAX_DIFFERING = 0.002
const update = process.env.UPDATE_GOLDENS === '1'
const snapshot = (name: string) => `${import.meta.dir}/snapshots/${name}.png`
const output = (name: string) => `${import.meta.dir}/output/${name}.png`

let server: ViteDevServer
let browser: Browser
let page: Page

beforeAll(async () => {
  server = await createServer({
    configFile: `${import.meta.dir}/../src/compose/golden/vite.config.ts`,
    root: import.meta.dir,
    server: { port: 0 },
  })
  await server.listen()
  browser = await launchGpuChromium(process.env.TRIMO_GOLDEN_HEADED !== '1', [
    '--force-device-scale-factor=1',
    '--font-render-hinting=none',
  ])
  page = await browser.newPage()
  page.on('pageerror', (error) => console.error(error.message))
  await page.goto(server.resolvedUrls!.local[0]!)
  await page.waitForFunction(
    () => typeof window.renderTextGolden === 'function'
  )
  const adapter = await gpuAdapter(page)
  if (process.env.TRIMO_GOLDEN_HEADED === '1')
    expect(adapter.isFallbackAdapter).toBe(false)
}, 60_000)

afterAll(async () => {
  await browser?.close()
  await server?.close()
})

test.each(Object.keys(GOLDEN_CASES))(
  '%s matches its golden',
  async (name) => {
    const file = Bun.file(snapshot(name))
    const golden = update ? null : (await file.bytes()).toBase64()
    const result = await page.evaluate(
      ([caseName, expected]) =>
        window.renderTextGolden(caseName, expected ?? null),
      [name, golden] as const
    )
    const png = Uint8Array.fromBase64(result.png)
    if (name === 'fallback') expect(result.missing).toEqual(['Nope-Regular'])
    else expect(result.missing).toEqual([])
    if (update) {
      await Bun.write(snapshot(name), png)
      return
    }
    if (result.differing === null)
      throw new Error('Missing reference comparison')
    if (result.differing > MAX_DIFFERING) {
      await mkdir(`${import.meta.dir}/output`, { recursive: true })
      await Bun.write(output(name), png)
    }
    expect(result.differing).toBeLessThanOrEqual(MAX_DIFFERING)
  },
  30_000
)
