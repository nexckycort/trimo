import { test } from '@e2e-dev/mobile'
import { expect } from 'e2e'
import { exportToGallery } from './support/exports.ts'
import { openSeededProject } from './support/saved-project.ts'
import { cutOutMiddle } from './support/timeline.ts'

test.beforeEach(async ({ app, device, screen }) => {
  await openSeededProject({ app, device, screen })
})

test('the video exports to the gallery', async ({ screen }) => {
  await exportToGallery(screen)
  await screen.getByRole('button', 'Done').tap()
  await expect(screen.getByTestId('timecode')).toBeVisible()
})

test('export settings are picked from the header and kept for the next project', async ({
  device,
  screen,
}) => {
  const chip = screen.getByTestId('export-settings')
  await chip.tap()
  await expect(
    screen.getByText('Smooth motion for everyday videos.')
  ).toBeVisible()
  await expect(screen.getByText('10 Mbps')).toBeVisible()
  await expect(screen.getByText(/Estimated size/)).toBeVisible()
  await screen.getByText('24 FPS', { exact: true }).tap()
  await expect(screen.getByText('Film look.')).toBeVisible()
  await screen.getByText('High', { exact: true }).tap()
  await expect(screen.getByText('16 Mbps')).toBeVisible()
  await chip.tap()
  await expect(screen.getByText('Frame rate')).toBeHidden()

  await screen.getByRole('button', 'Close').tap()
  await screen.getByRole('button', /^\d+\/\d+\/\d+$/).tap()
  await expect(screen.getByTestId('timecode')).toBeVisible()
  await chip.tap()
  await expect(screen.getByText('Film look.')).toBeVisible()
  await expect(screen.getByText('16 Mbps')).toBeVisible()
  await device.back()
  await expect(screen.getByText('Frame rate')).toBeHidden()
})

test('clips smaller than 1080p still export at 1080p by default', async ({
  screen,
}) => {
  await expect(screen.getByLabel('Export settings, 1080p')).toBeVisible()
  await screen.getByTestId('export-settings').tap()
  await expect(screen.getByText('720p', { exact: true })).toBeVisible()
  await expect(screen.getByText('1080p', { exact: true }).last()).toBeVisible()
})

test('edits are still there after leaving and reopening the project', async ({
  device,
  screen,
}) => {
  const total = await cutOutMiddle(screen, device)
  await screen.getByRole('button', 'Close').tap()
  await expect(screen.getByText(total)).toBeVisible()
  await screen.getByRole('button', /^\d+\/\d+\/\d+$/).tap()
  await expect(screen.getByTestId('timecode')).toHaveValue(
    new RegExp(` / ${total}$`)
  )
})
