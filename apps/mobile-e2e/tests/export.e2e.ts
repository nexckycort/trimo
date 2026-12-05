import { test } from '@e2e-dev/mobile'
import { expect } from 'e2e'
import { createProject, freshApp, tapOnceSettled } from './support/app.ts'
import { cutOutMiddle } from './support/timeline.ts'

test.beforeEach(async ({ app, device, screen }) => {
  await freshApp({ app, device, screen })
  await createProject(screen)
})

test('the video exports to the gallery', async ({ screen }) => {
  await screen.getByRole('button', 'Export').tap()
  await expect(screen.getByText('Resolution')).toBeVisible()
  await tapOnceSettled(screen.getByRole('button', 'Export').last())
  await expect(screen.getByText('Saved to gallery')).toBeVisible({
    timeout: 90_000,
  })
  await screen.getByRole('button', 'Done').tap()
  await expect(screen.getByTestId('timecode')).toBeVisible()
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
  await expect(screen.getByTestId('timecode')).toHaveValue(`00:00 / ${total}`)
})
