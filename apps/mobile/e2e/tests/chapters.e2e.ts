import { test } from '@e2e-dev/mobile'
import { expect } from 'e2e'
import { adb } from './support/adb.ts'
import { freshApp, killAndRelaunch } from './support/app.ts'
import { openFixtureProject } from './support/project.ts'
import { openTool } from './support/timeline.ts'

test.beforeEach(async ({ app, device, screen }) => {
  await freshApp({ app, device, screen })
  await openFixtureProject(device, screen, 'rough-cut')
  await openTool(
    screen,
    device,
    screen.getByTestId('tool-chapters'),
    screen.getByTestId('tool-media')
  )
  await screen.getByTestId('chapter-add').tap()
  await screen.getByRole('textbox', 'Chapter title').fill('First take')
  await screen.getByRole('textbox', 'Chapter time').fill('00:03.000')
  await screen.getByRole('button', 'Save').tap()
  await expect(screen.getByRole('button', 'Go to First take')).toBeVisible()
})

test('a chapter can be revisited, renamed and deleted after relaunch', async ({
  app,
  device,
  screen,
}) => {
  await expect(screen.getByRole('button', 'YouTube text')).toBeDisabled()
  await screen.getByRole('button', 'Go to First take').tap()
  await expect(screen.getByTestId('timecode')).toHaveValue(
    /^00:03 \/ 00:0[89]$/
  )

  adb(device, 'shell', 'input keyevent KEYCODE_HOME && sleep 1')
  await killAndRelaunch(app, device)
  await expect(screen.getByRole('heading', 'Chapters')).toBeVisible({
    timeout: 30_000,
  })
  await expect(screen.getByRole('button', 'Go to First take')).toBeVisible()

  await screen.getByRole('button', 'Edit First take').tap()
  await screen.getByRole('textbox', 'Chapter title').fill('Arrival')
  await screen.getByRole('button', 'Save').tap()
  await expect(screen.getByRole('button', 'Go to Arrival')).toBeVisible()

  await screen.getByRole('button', 'Delete Arrival').tap()
  await expect(screen.getByText('Delete chapter?')).toBeVisible()
  await screen.getByRole('button', 'Delete').tap()
  await expect(
    screen.getByText('Scrub to a moment in your video, then add a chapter.')
  ).toBeVisible()
})

test('duplicating a project keeps its chapters', async ({ device, screen }) => {
  await screen.getByRole('button', 'Close').tap()
  await screen.getByRole('button', 'More options for Rough cut').tap()
  await screen.getByRole('menuitem', 'Duplicate').tap()
  await screen.getByRole('button', 'Rough cut (copy)').tap()
  await expect(screen.getByTestId('timecode')).toBeVisible({ timeout: 30_000 })
  await openTool(
    screen,
    device,
    screen.getByTestId('tool-chapters'),
    screen.getByTestId('tool-media')
  )
  await expect(screen.getByRole('button', 'Go to First take')).toBeVisible()
})
