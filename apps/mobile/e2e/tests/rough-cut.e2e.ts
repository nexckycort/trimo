import { test } from '@e2e-dev/mobile'
import { expect } from 'e2e'
import { freshApp } from './support/app.ts'
import { openFixtureProject } from './support/project.ts'
import { openTool, selectClipAt } from './support/timeline.ts'

test.beforeEach(async ({ app, device, screen }) => {
  await freshApp({ app, device, screen })
  await openFixtureProject(device, screen, 'rough-cut')
})

test('remove silences cuts the gaps of a clip in one undo step', async ({
  device,
  screen,
}) => {
  const timecode = screen.getByTestId('timecode')
  await expect(timecode).toHaveValue(/ \/ 00:0[89]$/)
  await selectClipAt(screen, device, 0.5)
  await openTool(screen, device, screen.getByTestId('tool-clip.silences'))
  await expect(screen.getByText(/^Removes 2 silences, 2\.[56] s$/)).toBeVisible(
    { timeout: 30_000 }
  )

  await screen.getByRole('button', 'Remove silences').tap()
  await expect(screen.getByText('No silences found')).toBeVisible()
  await expect(timecode).toHaveValue(/ \/ 00:0[56]$/)

  await screen.getByRole('button', 'Undo').tap()
  await expect(timecode).toHaveValue(/ \/ 00:0[89]$/)
})

test('remove silences can cut every clip at once', async ({
  device,
  screen,
}) => {
  const timecode = screen.getByTestId('timecode')
  await selectClipAt(screen, device, 0.5)
  await openTool(screen, device, screen.getByTestId('tool-clip.silences'))
  await expect(screen.getByText(/^Removes 2 silences/)).toBeVisible({
    timeout: 30_000,
  })

  await screen.getByText('All clips').tap()
  await expect(screen.getByText(/^Removes 3 silences/)).toBeVisible({
    timeout: 30_000,
  })
  await screen.getByRole('button', 'Remove silences').tap()
  await expect(screen.getByText('No silences found')).toBeVisible()
  await expect(timecode).toHaveValue(/ \/ 00:0[34]$/)
})

test('snap cuts moves a cut onto the nearest beat and keeps the length', async ({
  device,
  screen,
}) => {
  const timecode = screen.getByTestId('timecode')
  const before = await timecode.inputValue()
  await selectClipAt(screen, device, 0.5)
  await openTool(screen, device, screen.getByTestId('tool-clip.snap-cuts'))
  await expect(screen.getByText('Snaps 1 cut to the beat')).toBeVisible()

  await screen.getByRole('button', 'Snap to beat').tap()
  await expect(screen.getByText('No cut is near a beat')).toBeVisible()
  await expect(timecode).toHaveValue(before)

  await screen.getByRole('button', 'Undo').tap()
  await expect(screen.getByText('Snaps 1 cut to the beat')).toBeVisible()
})
