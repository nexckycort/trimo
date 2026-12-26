import { test } from '@e2e-dev/mobile'
import { expect } from 'e2e'
import { adb } from './support/adb.ts'
import { box, freshApp, pickSeededMany, SEEDED } from './support/app.ts'

test('dragging the window over the video chooses the part a slot plays', async ({
  app,
  device,
  screen,
}) => {
  await freshApp({ app, device, screen })
  await screen.getByText('Templates', { exact: true }).first().tap()
  await screen.getByTestId('template-year-end').tap()
  await pickSeededMany(screen, [SEEDED.a, SEEDED.logo])
  await screen.getByRole('button', 'Next').tap()
  await expect(screen.getByTestId('timecode')).toBeVisible({ timeout: 30_000 })

  await screen.getByRole('button', 'Trim').tap()
  const strip = screen.getByTestId('trim-strip')
  const area = await box(strip)
  const y = Math.round(area.y + area.height / 2)
  const swipe = (from: number, to: number) =>
    adb(
      device,
      'shell',
      `input swipe ${Math.round(area.x + area.width * from)} ${y} ${Math.round(area.x + area.width * to)} ${y} 600`
    )
  swipe(0.25, 0.95)
  await expect(strip).not.toHaveAccessibleName(AT_START)
  swipe(0.75, 0.05)
  await expect(strip).toHaveAccessibleName(AT_START)
})

const AT_START = 'Choose the part that plays, 0:00.0'
