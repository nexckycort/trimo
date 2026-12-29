import { resolve } from 'node:path'
import { test } from '@e2e-dev/mobile'
import { expect } from 'e2e'
import { adb, PACKAGE } from './support/adb.ts'
import { pixelDifference, settled } from './support/pixels.ts'
import { openProjectArchive } from './support/project.ts'
import { scrubBy } from './support/timeline.ts'

if (process.env.TRIMO_LAYER_MATRIX === '1') {
  const restart = process.env.TRIMO_CHECK_RESTART === '1'
  const hold =
    restart || process.env.TRIMO_QUICK_RELEASE === '1' ? 0.05 : undefined
  const scenarios = restart
    ? ['both']
    : ['plain', 'cuts', 'overlay', 'both', 'photo']
  for (const scenario of scenarios) {
    test(`return to the same preview in bench-${scenario}`, async ({
      device,
      screen,
    }) => {
      const archive = `bench-${scenario}.trimo`
      await openProjectArchive(
        device,
        screen,
        resolve(
          import.meta.dirname,
          '../../../../scripts/bench/fixtures/layers',
          archive
        ),
        `trimo-e2e-${archive}`
      )
      const preview = screen.getByTestId('preview')
      await expect(preview).toBeVisible()
      const timecode = screen.getByTestId('timecode')
      await scrubBy(screen, device, 1.5, hold)
      const firstTime = await timecode.inputValue()
      const first = await settled(preview, 'first')
      await scrubBy(screen, device, 2.5, hold)
      let second = first
      await expect
        .poll(async () => {
          second = await settled(preview, 'second')
          return pixelDifference(first, second)
        })
        .toBeGreaterThan(0.005)
      await scrubBy(screen, device, -2.5, hold)
      await expect(timecode).toHaveValue(firstTime)
      await expect
        .poll(async () => {
          const returned = await preview.screenshot('returned')
          const difference = pixelDifference(first, returned)
          return (
            difference < 0.02 && difference < pixelDifference(second, returned)
          )
        })
        .toBe(true)
      if (scenario === 'both') {
        const play = screen.getByRole('button', /^(Play|Reproducir)$/)
        const pause = screen.getByRole('button', /^(Pause|Pausar)$/)
        const pid = restart ? adb(device, 'shell', 'pidof', PACKAGE).trim() : ''
        const stalls = () =>
          adb(
            device,
            'logcat',
            '-d',
            `--pid=${pid}`,
            '-s',
            'TrimoPreviewView:W'
          )
            .split('\n')
            .filter((line) => line.includes('Playback clock stalled')).length
        const before = restart ? stalls() : 0
        await play.tap()
        const pastOverlay = restart
          ? /^00:0[6-9] \/ 00:18$/
          : /^00:0[5-9] \/ 00:18$/
        await expect(timecode).toHaveValue(pastOverlay, {
          timeout: 15_000,
        })
        await pause.tap()
        await expect(play).toBeVisible()
        expect(
          pixelDifference(first, await preview.screenshot('past-overlay'))
        ).toBeGreaterThan(0.005)
        if (restart) {
          await scrubBy(screen, device, 1.5, hold)
          await play.tap()
          await expect(timecode).toHaveValue(/^00:1[2-6] \/ 00:18$/, {
            timeout: 15_000,
          })
          await pause.tap()
          await expect(play).toBeVisible()
          expect(stalls()).toBe(before)
        }
      }
      await screen.getByRole('button', /^(Close|Cerrar)$/).tap()
    })
  }
}
