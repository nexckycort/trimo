import { copyFile, mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'
import { MIN_MOTION_CONFIDENCE } from '@trimo/core'
import { $ } from 'bun'
import { chromium } from 'playwright'
import { build, preview } from 'vite'

const SECONDS = 60
const WIDTH = 1280
const shakeX = (t: number) =>
  160 +
  60 * Math.sin(2 * Math.PI * 1.3 * t) +
  25 * Math.sin(2 * Math.PI * 7 * t)
const shakeY = (t: number) =>
  90 +
  40 * Math.sin(2 * Math.PI * 0.9 * t) +
  15 * Math.sin(2 * Math.PI * 5.3 * t)

const percentile = (values: number[], share: number) =>
  values.map(Math.abs).sort((a, b) => a - b)[
    Math.floor(share * (values.length - 1))
  ]!

const bench = import.meta.dirname
const fixtures = resolve(bench, '../../../scripts/bench/fixtures/motion')
const outDir = resolve(fixtures, 'site')
const configFile = resolve(bench, 'vite.config.ts')
const clip = resolve(fixtures, 'shaky-720p.mp4')

if (!Bun.which('ffmpeg'))
  throw new Error('FFmpeg is required for the shaky fixture')
await mkdir(fixtures, { recursive: true })
if (!(await Bun.file(clip).exists())) {
  const texture = resolve(fixtures, 'texture.png')
  await $`ffmpeg -hide_banner -loglevel error -y -f lavfi -i testsrc2=s=1600x900:d=1 -frames:v 1 ${texture}`
  const x = `160+60*sin(2*PI*1.3*t)+25*sin(2*PI*7*t)`
  const y = `90+40*sin(2*PI*0.9*t)+15*sin(2*PI*5.3*t)`
  await $`ffmpeg -hide_banner -loglevel error -y -loop 1 -framerate 30 -i ${texture} -vf ${`format=rgb24,crop=1280:720:x='${x}':y='${y}',format=yuv420p`} -t ${SECONDS} -c:v libx264 -profile:v baseline -preset veryfast -b:v 3M -g 30 -movflags +faststart ${clip}`
}
await build({
  configFile,
  publicDir: false,
  logLevel: 'warn',
  build: {
    outDir,
    emptyOutDir: true,
    rollupOptions: { input: resolve(bench, 'motion.html') },
  },
})
await copyFile(clip, resolve(outDir, 'shaky-720p.mp4'))
const server = await preview({
  configFile,
  build: { outDir },
  preview: { port: 0 },
})
try {
  const executablePath = process.env.TRIMO_CHROMIUM_PATH
  const browser = await chromium.launch({
    ...(executablePath ? { executablePath } : { channel: 'chrome' }),
    headless: !process.argv.includes('--headed'),
  })
  try {
    const page = await browser.newPage()
    page.on('pageerror', (error) => console.error(error.message))
    await page.goto(new URL('motion.html', server.resolvedUrls!.local[0]).href)
    await page.waitForFunction(() => 'runMotionBenchmark' in window)
    const result = await page.evaluate(() =>
      window.runMotionBenchmark('shaky-720p.mp4')
    )
    const track = result.track
    const errors = track.timesUs.slice(1).map((timeUs, index) => {
      const t = timeUs / 1e6
      const before = track.timesUs[index]! / 1e6
      return {
        x:
          track.dx[index + 1]! * WIDTH +
          (Math.round(shakeX(t)) - Math.round(shakeX(before))),
        y:
          (track.dy[index + 1]! * (WIDTH * 9)) / 16 +
          (Math.round(shakeY(t)) - Math.round(shakeY(before))),
      }
    })
    console.log(
      JSON.stringify(
        {
          chrome: browser.version(),
          clipSeconds: SECONDS,
          analysisSeconds: result.analysisMs / 1000,
          realtime: SECONDS / (result.analysisMs / 1000),
          samples: track.timesUs.length,
          progressEvents: result.progressEvents,
          size: `${track.width}x${track.height}`,
          errorPx: {
            p50: percentile(
              errors.flatMap((error) => [error.x, error.y]),
              0.5
            ),
            p95: percentile(
              errors.flatMap((error) => [error.x, error.y]),
              0.95
            ),
            max: percentile(
              errors.flatMap((error) => [error.x, error.y]),
              1
            ),
          },
          unconfident: track.confidence.filter(
            (confidence) => confidence < MIN_MOTION_CONFIDENCE
          ).length,
          cuts: track.cut.filter(Boolean).length,
          missed: errors.filter(
            (error) => Math.abs(error.x) > 4 || Math.abs(error.y) > 4
          ).length,
        },
        null,
        2
      )
    )
  } finally {
    await browser.close()
  }
} finally {
  await new Promise<void>((done) => server.httpServer.close(() => done()))
}
