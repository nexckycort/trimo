import { test } from '@e2e-dev/mobile'
import { expect } from 'e2e'
import { createProject, freshApp } from './support/app.ts'
import { cutOutMiddle } from './support/timeline.ts'

test.beforeEach(async ({ app, device, screen }) => {
  await freshApp({ app, device, screen })
  await createProject(screen)
})

test('the video exports to the gallery', async ({ screen }) => {
  await screen.getByTestId('export-start').tap()
  await expect(screen.getByText('Saved to gallery')).toBeVisible({
    timeout: 90_000,
  })
  await screen.getByRole('button', 'Done').tap()
  await expect(screen.getByTestId('timecode')).toBeVisible()
})

test('export settings are picked from the header and kept for the next project', async ({
  screen,
}) => {
  const chip = screen.getByTestId('export-settings')
  await chip.tap()
  await expect(screen.getByText('Standard for most videos')).toBeVisible()
  await expect(screen.getByText('10 Mbps')).toBeVisible()
  await expect(screen.getByText(/Estimated file size/)).toBeVisible()
  await screen.getByText('24', { exact: true }).tap()
  await expect(screen.getByText('Film look')).toBeVisible()
  await screen.getByText('Higher').tap()
  await expect(screen.getByText('16 Mbps')).toBeVisible()
  await chip.tap()
  await expect(screen.getByText('Frame rate')).toBeHidden()

  await screen.getByRole('button', 'Close').tap()
  await screen.getByRole('button', /^\d+\/\d+\/\d+$/).tap()
  await expect(screen.getByTestId('timecode')).toBeVisible()
  await chip.tap()
  await expect(screen.getByText('Film look')).toBeVisible()
  await expect(screen.getByText('16 Mbps')).toBeVisible()
  const timeline = await screen.getByTestId('timeline').boundingBox()
  if (!timeline) throw new Error('The timeline is not on screen')
  await screen.tapAt({
    x: Math.round(timeline.x + timeline.width / 2),
    y: Math.round(timeline.y + timeline.height - 8),
  })
  await expect(screen.getByText('Frame rate')).toBeHidden()
})

test('clips smaller than 1080p still export at 1080p by default', async ({
  screen,
}) => {
  await expect(screen.getByLabel('Export settings, 1080p')).toBeVisible()
  await screen.getByTestId('export-settings').tap()
  await expect(
    screen.getByText('Sharp on phones and social media')
  ).toBeVisible()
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
  await expect(screen.getByText('2 clips', { exact: false })).toBeVisible()
  await screen.getByRole('button', /^\d+\/\d+\/\d+$/).tap()
  await expect(screen.getByTestId('timecode')).toHaveValue(
    new RegExp(` / ${total}$`)
  )
})
