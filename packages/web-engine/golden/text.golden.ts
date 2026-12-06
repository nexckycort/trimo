import { afterAll, beforeAll, expect, test } from 'bun:test'
import { mkdir } from 'node:fs/promises'
import { type Browser, chromium, type Page } from 'playwright'
import { createServer, type ViteDevServer } from 'vite'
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
    configFile: `${import.meta.dir}/vite.config.ts`,
    server: { port: 0 },
    logLevel: 'error',
  })
  await server.listen()
  const executablePath = process.env.TRIMO_CHROMIUM_PATH
  browser = await chromium.launch({
    ...(executablePath ? { executablePath } : { channel: 'chromium' }),
    headless: process.env.TRIMO_GOLDEN_HEADED !== '1',
    args: [
      '--enable-unsafe-webgpu',
      '--enable-features=Vulkan',
      '--use-angle=vulkan',
      '--force-device-scale-factor=1',
      '--font-render-hinting=none',
    ],
  })
  page = await browser.newPage()
  page.on('pageerror', (error) => console.error(error.message))
  await page.goto(server.resolvedUrls!.local[0]!)
  await page.waitForFunction(
    () => typeof window.renderTextGolden === 'function'
  )
  const fallback = await page.evaluate(
    async () => (await navigator.gpu?.requestAdapter())?.info.isFallbackAdapter
  )
  if (process.env.TRIMO_GOLDEN_HEADED === '1') expect(fallback).toBe(false)
}, 60_000)

afterAll(async () => {
  await browser?.close()
  await server?.close()
})

test.each(Object.keys(GOLDEN_CASES))(
  '%s matches its golden',
  async (name) => {
    const file = Bun.file(snapshot(name))
    const golden =
      !update && (await file.exists()) ? (await file.bytes()).toBase64() : null
    const result = await page.evaluate(
      ([caseName, expected]) =>
        window.renderTextGolden(caseName, expected ?? null),
      [name, golden] as const
    )
    const png = Uint8Array.fromBase64(result.png)
    if (name === 'fallback') expect(result.missing).toEqual(['Nope-Regular'])
    else expect(result.missing).toEqual([])
    if (result.differing === null) {
      await Bun.write(snapshot(name), png)
      return
    }
    if (result.differing > MAX_DIFFERING) {
      await mkdir(`${import.meta.dir}/output`, { recursive: true })
      await Bun.write(output(name), png)
    }
    expect(result.differing).toBeLessThanOrEqual(MAX_DIFFERING)
  },
  30_000
)
