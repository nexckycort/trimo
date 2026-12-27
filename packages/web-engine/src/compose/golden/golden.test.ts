import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { rejects } from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import type { Browser, Page } from 'playwright'
import type { ViteDevServer } from 'vite'
import { gpuAdapter, launchGpuChromium } from '../../gpu.test-support.ts'
import { renderReference } from './reference.test-support.ts'
import { goldenScenes } from './scenes.ts'

const RESULTS = `${import.meta.dir}/../../../bench/results/golden`
const EDGE = 24
const TOLERANCE = 10

let server: ViteDevServer
let browser: Browser
let page: Page

const encode = (pixels: Uint8ClampedArray) => new Uint8Array(pixels).toBase64()
const decode = (base64: string) => Uint8Array.fromBase64(base64)

const difference = (
  actual: Uint8Array,
  expected: Uint8ClampedArray,
  width: number
) => {
  const channel = (pixel: number, offset: number) =>
    Math.max(
      Math.abs(expected[pixel * 4]! - expected[offset * 4]!),
      Math.abs(expected[pixel * 4 + 1]! - expected[offset * 4 + 1]!),
      Math.abs(expected[pixel * 4 + 2]! - expected[offset * 4 + 2]!)
    )
  const height = expected.length / 4 / width
  const flat = (x: number, y: number) =>
    [-1, 0, 1].every((dy) =>
      [-1, 0, 1].every((dx) => {
        const nx = Math.min(width - 1, Math.max(0, x + dx))
        const ny = Math.min(height - 1, Math.max(0, y + dy))
        return channel(y * width + x, ny * width + nx) <= EDGE
      })
    )
  let compared = 0
  let total = 0
  let outliers = 0
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      if (!flat(x, y)) continue
      const pixel = (y * width + x) * 4
      const error = Math.max(
        Math.abs(actual[pixel]! - expected[pixel]!),
        Math.abs(actual[pixel + 1]! - expected[pixel + 1]!),
        Math.abs(actual[pixel + 2]! - expected[pixel + 2]!)
      )
      compared++
      total += error
      if (error > TOLERANCE) outliers++
    }
  return { compared, mean: total / compared, outliers: outliers / compared }
}

const save = async (
  name: string,
  kind: string,
  base64: string,
  width: number,
  height: number
) => {
  const png = await page.evaluate(
    (input) => window.encodePng(input.base64, input.width, input.height),
    { base64, width, height }
  )
  await mkdir(RESULTS, { recursive: true })
  await Bun.write(
    `${RESULTS}/${name.replaceAll(' ', '-')}-${kind}.png`,
    decode(png)
  )
}

const jitter = (positions: number[]) =>
  Math.max(
    ...positions.slice(1).map((x, index) => Math.abs(x - positions[index]!))
  )

const near = (actual: number[], expected: number[]) =>
  actual.length === 3 &&
  expected.length === 3 &&
  actual.every((value, index) => Math.abs(value - expected[index]!) <= 40)

describe.skipIf(process.env.TRIMO_GOLDEN !== '1')('golden frames', () => {
  beforeAll(async () => {
    const { createServer } = await import('vite')
    server = await createServer({
      configFile: `${import.meta.dir}/vite.config.ts`,
      server: { port: 0 },
    })
    await server.listen()
    browser = await launchGpuChromium(process.env.TRIMO_GOLDEN_HEADED !== '1')
    page = await browser.newPage()
    page.on('pageerror', (error) => console.error(error.message))
    await page.goto(server.resolvedUrls!.local[0]!)
    await page.waitForFunction(() => typeof window.renderGolden === 'function')
    const adapter = await gpuAdapter(page)
    console.log(browser.version(), adapter)
    if (process.env.TRIMO_GOLDEN_HEADED === '1')
      expect(adapter.isFallbackAdapter).toBe(false)
  }, 60_000)

  afterAll(async () => {
    await browser?.close()
    await server?.close()
  })

  goldenScenes().forEach((scene) => {
    test(scene.name, async () => {
      const actual = await page.evaluate(
        (name) => window.renderGolden(name),
        scene.name
      )
      const expected = renderReference(scene)
      const result = difference(decode(actual), expected, scene.width)
      if (
        process.env.TRIMO_GOLDEN_SAVE === '1' ||
        result.outliers > 0.005 ||
        result.mean > 2
      ) {
        await save(scene.name, 'actual', actual, scene.width, scene.height)
        await save(
          scene.name,
          'expected',
          encode(expected),
          scene.width,
          scene.height
        )
      }
      expect(result.compared).toBeGreaterThan(scene.width * scene.height * 0.5)
      expect(result.outliers).toBeLessThanOrEqual(0.005)
      expect(result.mean).toBeLessThanOrEqual(2)
    })
  })

  test('a rotated video shows upright', async () => {
    const pixels = decode(
      await page.evaluate(() => window.renderRotatedVideo())
    )
    const at = (x: number, y: number) => [
      ...pixels.subarray((y * 108 + x) * 4, (y * 108 + x) * 4 + 3),
    ]
    expect(near(at(27, 60), [0, 0, 255])).toBe(true)
    expect(near(at(81, 60), [255, 0, 0])).toBe(true)
    expect(near(at(27, 132), [255, 255, 255])).toBe(true)
    expect(near(at(81, 132), [0, 255, 0])).toBe(true)
    expect(near(at(54, 10), [0x33, 0x66, 0xcc])).toBe(true)
  })

  test('a rotated video is stabilized upright', async () => {
    const pixels = decode(
      await page.evaluate(() => window.renderRotatedVideo(0.5))
    )
    const at = (x: number, y: number) => [
      ...pixels.subarray((y * 108 + x) * 4, (y * 108 + x) * 4 + 3),
    ]
    expect(near(at(81, 60), [0, 0, 255])).toBe(true)
    expect(near(at(100, 60), [0, 0, 255])).toBe(true)
    expect(near(at(81, 132), [255, 255, 255])).toBe(true)
    expect(near(at(100, 132), [255, 255, 255])).toBe(true)
  })

  test('the shaky fixture renders steady once stabilized', async () => {
    const shaky = jitter(await page.evaluate(() => window.measureShake(false)))
    const steady = jitter(await page.evaluate(() => window.measureShake(true)))
    expect(shaky).toBeGreaterThan(2.5)
    expect(steady).toBeLessThan(shaky * 0.1)
  })

  test('GIF export rounds a short last interval to the nearest frame', async () => {
    expect(await page.evaluate(() => window.exportStill('gif'))).toBe(30)
  }, 30_000)

  test('export rejects an invalid LUT instead of silently dropping it', async () => {
    await rejects(
      page.evaluate(() => window.exportStill('lut')),
      /Could not load LUT: invalid/
    )
  }, 30_000)

  test('export rejects a damaged font instead of substituting another', async () => {
    await rejects(
      page.evaluate(() => window.exportStill('font')),
      /Could not load font: imported/
    )
  }, 30_000)

  test('motion cancellation in the first progress callback stops startup', async () => {
    await rejects(
      page.evaluate(() => window.cancelMotion()),
      /Stopped at initial progress/
    )
  }, 10_000)

  test('flash redraws a still as playback advances', async () => {
    await page.evaluate(() => window.renderStillPlayback('flash'))
  }, 10_000)

  test.each(['glitch', 'vhs', 'sparkle'] as const)(
    '%s changes the pattern without flattening it',
    async (kind) => {
      const original = decode(
        await page.evaluate(() => window.renderGolden('fit'))
      )
      const actual = decode(
        await page.evaluate(
          (effect) => window.renderGolden('fit', effect),
          kind
        )
      )
      expect(actual.length).toBe(original.length)
      expect(
        actual.some((value, i) => Math.abs(value - original[i]!) > 1)
      ).toBe(true)
      expect(
        new Set(actual.filter((_, i) => i % 4 === 0)).size
      ).toBeGreaterThan(10)
    }
  )

  test('playback redraws when adjacent overlays share an image', async () => {
    await page.evaluate(() => window.renderStillPlayback('overlays'))
  }, 10_000)
})
