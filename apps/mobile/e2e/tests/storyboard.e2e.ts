import { type Device, test } from '@e2e-dev/mobile'
import { type App, expect, type Locator, type Screen } from 'e2e'
import { adb, PACKAGE } from './support/adb.ts'
import { killAndRelaunch } from './support/app.ts'
import { openSavedFixture } from './support/saved-project.ts'
import { openTool, scrubBy } from './support/timeline.ts'

const PROJECTS = `/data/data/${PACKAGE}/files/projects`

test.beforeEach(async ({ app, device, screen }) => {
  await openSavedFixture({ app, device, screen }, 'rough-cut')
  await openStoryboard(screen, device)
  await expect(screen.getByRole('button', 'Undo')).toBeVisible()
})

test('a plan is reordered, jumps to its cues and survives a relaunch', async ({
  app,
  device,
  screen,
}) => {
  await screen.getByRole('button', 'Done').tap()
  await scrubBy(screen, device, 1.5)
  await openStoryboard(screen, device)

  await addShot(screen, 'Intro', { playhead: true })
  await addShot(screen, 'Beach', { cue: '3' })
  await addShot(screen, 'Outro', { cue: '5' })
  await expect(await row(screen, /^Go to cue: Intro/)).toBeVisible()

  await (await row(screen, 'Move up: Outro')).tap()
  await expect(await row(screen, 'Move down: Beach')).toBeDisabled()
  await expect(await row(screen, 'Move up: Outro')).toBeEnabled()
  await expect(await row(screen, 'Move up: Intro')).toBeDisabled()

  await (await row(screen, /^Go to cue: Beach/)).tap()
  await expect(screen.getByTestId('timecode')).toHaveValue(
    /^00:03 \/ 00:0[89]$/
  )

  await expect
    .poll(() => stored(device))
    .toMatch(/Intro[\s\S]*Outro[\s\S]*Beach/)
  await relaunch(app, device)
  await expect(screen.getByRole('heading', 'Storyboard')).toBeVisible({
    timeout: 30_000,
  })
  await expect(await row(screen, 'Move up: Intro')).toBeDisabled()
  await expect(await row(screen, 'Move up: Outro')).toBeEnabled()
  await expect(await row(screen, 'Move down: Beach')).toBeDisabled()
})

test('copying the cues to the timeline adds each marker once', async ({
  screen,
}) => {
  await addShot(screen, 'Beach', { cue: '3' })
  await addShot(screen, 'Outro', { cue: '5' })
  const copy = await header(screen, 'button', 'Copy cues to timeline')
  await copy.tap()
  await expect(screen.getByText('Added 2 markers.')).toBeVisible()
  await copy.tap()
  await expect(
    screen.getByText('There are already markers at these times.')
  ).toBeVisible()
  await expect(screen.getByRole('button', 'Undo')).toBeEnabled()
  await screen.getByRole('button', 'Undo').tap()
  await copy.tap()
  await expect(screen.getByText('Added 2 markers.')).toBeVisible()
})

test('moving a shot under a filter skips the shots that are hidden', async ({
  screen,
}) => {
  await addShot(screen, 'Detail', { status: 'Filmed' })
  await addShot(screen, 'Wide')
  await addShot(screen, 'Close')
  await (await row(screen, 'Move down: Detail')).tap()

  await (await header(screen, 'radio', 'Planned')).tap()
  await expect(screen.getByRole('button', 'Edit: Detail')).toBeHidden()
  await (await row(screen, 'Move up: Close')).tap()

  await (await header(screen, 'radio', 'All shots')).tap()
  await expect(await row(screen, 'Move up: Close')).toBeDisabled()
  await expect(await row(screen, 'Move down: Detail')).toBeDisabled()
})

test('duplicating a project keeps its storyboard', async ({
  device,
  screen,
}) => {
  await addShot(screen, 'Intro')
  await screen.getByRole('button', 'Close').tap()
  await screen.getByRole('button', 'More options for Rough cut').tap()
  await screen.getByRole('menuitem', 'Duplicate').tap()
  await screen.getByRole('button', 'Rough cut (copy)').tap()
  await expect(screen.getByTestId('timecode')).toBeVisible({ timeout: 30_000 })
  await openStoryboard(screen, device)
  await expect(await row(screen, 'Edit: Intro')).toBeVisible()
})

test('deleting a project deletes its storyboard', async ({
  device,
  screen,
}) => {
  await addShot(screen, 'Intro')
  await expect.poll(() => stored(device)).toContain('Intro')
  await screen.getByRole('button', 'Close').tap()
  await screen.getByRole('button', 'More options for Rough cut').tap()
  await screen.getByRole('menuitem', 'Delete').tap()
  await screen.getByRole('button', 'Delete').tap()
  await expect(screen.getByRole('button', 'Rough cut')).toBeHidden()
  expect(adb(device, 'shell', `su 0 ls ${PROJECTS}`)).not.toContain(
    '.storyboard'
  )
})

test('a damaged storyboard is kept until the user confirms a reset', async ({
  app,
  device,
  screen,
}) => {
  await addShot(screen, 'Intro')
  await expect.poll(() => stored(device)).toContain('Intro')
  adb(device, 'shell', 'am', 'force-stop', PACKAGE)
  adb(
    device,
    'shell',
    `su 0 sh -c 'for file in ${PROJECTS}/*.storyboard; do echo broken > $file; done'`
  )
  await app.open()
  await expect(
    screen.getByText('The saved plan cannot be read. Trimo did not replace it.')
  ).toBeVisible({ timeout: 30_000 })

  await screen.getByTestId('storyboard-reset').tap()
  await expect(screen.getByText('Reset the storyboard?')).toBeVisible()
  await screen.getByRole('button', 'Cancel').tap()
  expect(stored(device)).toContain('broken')

  await screen.getByTestId('storyboard-reset').tap()
  await screen.getByRole('button', 'Reset plan').last().tap()
  await expect(
    screen.getByText(
      'Plan before importing. Open a shot to set its notes, status and position in the edit.'
    )
  ).toBeVisible()
  await expect.poll(() => stored(device)).toContain('"shots":[]')
})

const openStoryboard = async (screen: Screen, device: Device) => {
  const tool = screen.getByTestId('tool-storyboard')
  if (await tool.isVisible()) return tool.tap()
  return openTool(screen, device, tool, screen.getByTestId('tool-media'))
}

const addShot = async (
  screen: Screen,
  title: string,
  options: { cue?: string; playhead?: true; status?: 'Filmed' } = {}
) => {
  await (await header(screen, 'button', 'New shot')).tap()
  await screen.getByRole('textbox', 'Shot title').fill(title)
  if (options.cue)
    await screen
      .getByRole('textbox', 'Timeline cue (seconds)')
      .fill(options.cue)
  if (options.playhead) await screen.getByRole('button', 'Use playhead').tap()
  if (options.status)
    await screen.getByRole('radio', options.status).last().tap()
  await screen.getByRole('button', 'Save').tap()
  await expect(await row(screen, `Edit: ${title}`)).toBeVisible()
}

const reveal = async (screen: Screen, target: Locator) => {
  if (await target.isVisible()) return
  const list = screen.getByTestId('storyboard-list')
  await list.scrollTo('top', { timeout: 20_000 })
  await list.scrollUntilVisible(target)
}

const header = async (
  screen: Screen,
  role: 'button' | 'radio',
  name: string
) => {
  const control = screen.getByRole(role, name)
  await reveal(screen, control)
  return control
}

const row = async (screen: Screen, name: string | RegExp) => {
  const button = screen.getByRole('button', name)
  await reveal(screen, button)
  return button
}

const stored = (device: Device) =>
  adb(device, 'shell', `su 0 sh -c 'cat ${PROJECTS}/*.storyboard'`)

const relaunch = async (app: App, device: Device) => {
  adb(device, 'shell', 'input keyevent KEYCODE_HOME && sleep 1')
  await killAndRelaunch(app, device)
}
