import { test } from '@e2e-dev/mobile'
import { expect } from 'e2e'
import { clearLog } from './support/adb.ts'
import { openSavedFixture } from './support/saved-project.ts'
import { openTool, scrubBy } from './support/timeline.ts'

test('a failed beat analysis shows only on the audio it ran on', async ({
  app,
  device,
  screen,
}) => {
  await openSavedFixture({ app, device, screen }, 'beat-failure')
  await openTool(screen, device, screen.getByTestId('tool-audio'))
  await openTool(screen, device, screen.getByTestId('tool-audio.beats'))
  const failed = screen.getByText('Could not find the beats in this audio.')
  await screen.getByRole('button', 'Detect').tap()
  await expect(failed).toBeVisible({ timeout: 30_000 })

  await scrubBy(screen, device, 3)
  await expect(failed).toBeHidden()

  await scrubBy(screen, device, -2.5)
  await expect(failed).toBeVisible()
  clearLog(device)
})
