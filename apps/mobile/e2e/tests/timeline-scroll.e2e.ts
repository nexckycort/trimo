import { test } from '@e2e-dev/mobile'
import { expect } from 'e2e'
import { at, box } from './support/app.ts'
import { openSavedFixture } from './support/saved-project.ts'
import { dragWithoutFling } from './support/timeline.ts'

test('scrolling a tall timeline leaves the preview and playhead in place', async ({
  app,
  device,
  screen,
}) => {
  await openSavedFixture({ app, device, screen }, 'many-overlays')
  const timeline = await box(screen.getByTestId('timeline'))
  const preview = screen.getByTestId('preview')
  const height = (await box(preview)).height
  expect(height).toBeGreaterThan(timeline.height / 2)
  const time = screen.getByTestId('timecode')
  const before = await time.inputValue()
  const mute = screen.getByRole('button', 'Mute clip audio')
  await expect(mute).toBeVisible()
  const bottom = at(timeline, 0.7, 0.9)
  const top = at(timeline, 0.7, 0.1)
  dragWithoutFling(device, bottom, top)
  await expect(mute).toBeHidden()
  expect((await box(preview)).height).toBe(height)
  await expect(time).toHaveValue(before)
  dragWithoutFling(device, top, bottom)
  await expect(mute).toBeVisible()
})
