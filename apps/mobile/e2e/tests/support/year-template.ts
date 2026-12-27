import { test } from '@e2e-dev/mobile'
import { expect } from 'e2e'
import { playbackErrors } from './adb.ts'
import {
  box,
  freshApp,
  mediaOptimized,
  openTemplate,
  at,
  SEEDED,
} from './app.ts'
import { pixelDifference } from './pixels.ts'

export const yearTemplateTest = (scenario: {
  title: string
  id: string
  scrub: number
  timecode: RegExp
  changed: number
}) =>
  test(scenario.title, async ({ app, device, screen }) => {
    await freshApp({ app, device, screen })
    await openTemplate(screen, scenario.id, [SEEDED.a, SEEDED.b])

    const timecode = screen.getByTestId('timecode')
    await expect(timecode).toHaveValue(/ \/ 00:14$/, { timeout: 30_000 })
    await mediaOptimized(screen)
    const preview = screen.getByTestId('preview')
    const opening = await preview.screenshot('opening')
    await screen.getByRole('button', 'Play').tap()
    await expect(timecode).toHaveValue(/^00:(0[1-9]|1\d) \//, {
      timeout: 30_000,
    })
    await screen.getByRole('button', 'Pause').tap()

    const bar = await box(screen.getByTestId('template-scrub'))
    await screen.tapAt(at(bar, scenario.scrub, 0.5))
    await expect(timecode).toHaveValue(scenario.timecode)
    await expect
      .poll(
        async () => pixelDifference(opening, await preview.screenshot('later')),
        { timeout: 40_000 }
      )
      .toBeGreaterThan(scenario.changed)
    expect(playbackErrors(device)).toBe(0)
  })
