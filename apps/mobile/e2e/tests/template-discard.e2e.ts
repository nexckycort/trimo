import { test } from '@e2e-dev/mobile'
import { expect } from 'e2e'
import { pickSeeded, SEEDED } from './support/app.ts'
import { fillGalleryTemplate } from './support/gallery-template.ts'
import { openSeededProject } from './support/saved-project.ts'

test('reopening saved picks lets a photo replace the first video', async ({
  app,
  device,
  screen,
}) => {
  await openSeededProject({ app, device, screen })
  const template = await fillGalleryTemplate(screen)
  const next = screen.getByRole('button', 'Next')
  await expect(next).toBeEnabled({ timeout: 20_000 })
  await screen.getByRole('button', 'Close').tap()
  await template.tap()
  await expect(next).toBeEnabled({ timeout: 20_000 })
  const first = screen.getByRole('button', /^Slot 1,/)
  await first.tap()
  await pickSeeded(screen, SEEDED.logo)
  await next.tap()
  const timecode = screen.getByTestId('timecode')
  await expect(timecode).toBeVisible({ timeout: 30_000 })
  await expect(first).toBeSelected()
  const trim = screen.getByRole('button', 'Trim')
  await expect(trim).toBeHidden()
  await screen.getByRole('button', /^Slot 2,/).tap()
  await expect(trim).toBeVisible()
  await expect(timecode).toHaveValue(/^00:0[4-7] \/ 00:08$/)
})
