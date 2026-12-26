import { test } from '@e2e-dev/mobile'
import { expect } from 'e2e'
import { freshApp, pickSeededMany, SEEDED } from './support/app.ts'

test('leaving a template keeps the picks and the edited video', async ({
  app,
  device,
  screen,
}) => {
  await freshApp({ app, device, screen })
  const next = screen.getByRole('button', 'Next')
  const close = screen.getByRole('button', 'Close')
  const timecode = screen.getByTestId('timecode')
  await screen.getByText('Templates', { exact: true }).first().tap()
  await screen.getByTestId('template-year-end').tap()
  await pickSeededMany(screen, [SEEDED.a, SEEDED.logo])
  await expect(next).toBeVisible({ timeout: 20_000 })

  await close.tap()
  await screen.getByTestId('template-year-end').tap()
  await expect(next).toBeVisible({ timeout: 20_000 })
  await next.tap()
  await expect(timecode).toBeVisible({ timeout: 30_000 })

  await close.tap()
  await screen.getByTestId('template-draft').first().tap()
  await expect(timecode).toBeVisible({ timeout: 30_000 })

  await close.tap()
  await screen.getByRole('button', 'More options for My 2026 rewind').tap()
  await screen.getByRole('menuitem', 'Delete').tap()
  await screen.getByRole('button', 'Delete').tap()
  await expect(screen.getByTestId('template-draft')).toBeHidden()
})
