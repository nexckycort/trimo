import { test } from '@e2e-dev/mobile'
import { expect } from 'e2e'
import { pickSeeded, SEEDED } from './support/app.ts'
import { fillGalleryTemplate } from './support/gallery-template.ts'
import { openSeededProject } from './support/saved-project.ts'

test('a gallery project can be reused, replaced and undone in the template editor', async ({
  app,
  device,
  screen,
}) => {
  await openSeededProject({ app, device, screen })
  await fillGalleryTemplate(screen)
  await screen.getByRole('button', 'Next').tap()
  await expect(screen.getByTestId('timecode')).toBeVisible({ timeout: 30_000 })
  await screen.getByRole('button', 'Trim').tap()
  await expect(
    screen.getByText(
      'This video already fits the slot. Choose a longer video to trim it.'
    )
  ).toBeVisible()
  const second = screen.getByRole('button', /^Slot 2,/)
  await second.tap()
  await expect(second).toBeSelected()
  await expect(screen.getByTestId('timecode')).toHaveValue('00:04 / 00:08')
  await screen.getByRole('button', 'Replace').tap()
  await pickSeeded(screen, SEEDED.logo)
  await screen.getByRole('button', 'Undo').tap()
  await expect(screen.getByRole('button', 'Redo')).toBeEnabled()
  await expect(screen.getByTestId('preview')).toBeVisible()
  await screen.getByRole('button', 'Close').tap()
  await screen.getByRole('tab', 'Explore').tap()
  await screen.getByTestId('template-draft').tap()
  await expect(second).toBeVisible()
  await expect(screen.getByRole('button', 'Redo')).toBeEnabled()
  await screen.getByRole('button', 'Redo').tap()
  await expect(screen.getByRole('button', 'Undo')).toBeEnabled()
})
