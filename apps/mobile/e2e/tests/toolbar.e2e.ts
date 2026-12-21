import { test } from '@e2e-dev/mobile'
import { expect } from 'e2e'
import { createProject, freshApp } from './support/app.ts'
import { scrubBy, selectClipAt } from './support/timeline.ts'

test.beforeEach(async ({ app, device, screen }) => {
  await freshApp({ app, device, screen })
  await createProject(screen)
})

test('the bar follows the selection and the system back returns to the project tools', async ({
  device,
  screen,
}) => {
  for (const id of ['media', 'audio', 'text', 'overlay', 'filters'])
    await expect(screen.getByTestId(`tool-${id}`)).toBeVisible()

  await selectClipAt(screen, device, 0.5)
  for (const id of ['split', 'speed', 'volume', 'animation', 'delete'])
    await expect(screen.getByTestId(`tool-clip.${id}`)).toBeVisible()
  await expect(screen.getByRole('button', 'Back')).toBeHidden()

  await device.back()
  await expect(screen.getByTestId('tool-media')).toBeVisible()
  await expect(screen.getByTestId('timecode')).toBeVisible()
})

test('Split is off while the playhead sits on a clip edge', async ({
  device,
  screen,
}) => {
  const split = screen.getByTestId('tool-clip.split')
  await selectClipAt(screen, device, 0.5)
  await expect(split).toBeDisabled()
  await scrubBy(screen, device, 2)
  await expect(split).toBeEnabled()
})
