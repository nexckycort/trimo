import { type Device, test } from '@e2e-dev/mobile'
import { type App, expect, type Screen } from 'e2e'
import { appData } from './support/adb.ts'
import { addText, createProject, killAndRelaunch } from './support/app.ts'
import { openSeededProject } from './support/saved-project.ts'

test.beforeEach(async ({ app, device, screen }) => {
  await openSeededProject({ app, device, screen })
  await addText(screen, 'Hola e2e')
  await screen.getByTestId('tool-text.templates').tap()
})

test('a saved template restyles another text after a restart, and is renamed and deleted', async ({
  app,
  device,
  screen,
}) => {
  await screen.getByTestId('text-template-impact').tap()
  await expect(screen.getByTestId('text-template-impact')).toBeSelected()
  await screen.getByTestId('text-template-tab-mine').tap()
  await expect(
    screen.getByText(/^Save the style and animations of this text/)
  ).toBeVisible()
  await screen.getByTestId('text-template-save').tap()
  await screen.getByRole('textbox', 'Template name').fill('Intro')
  await screen.getByRole('button', 'Save').tap()
  await expect(screen.getByRole('button', 'Intro')).toBeSelected()
  await screen.getByRole('button', 'Done').tap()
  await screen.getByRole('button', 'Close').tap()

  await killAndRelaunch(app, device)
  await createProject(screen)
  await addText(screen, 'Otro')
  await screen.getByTestId('tool-text.templates').tap()
  await screen.getByTestId('text-template-tab-mine').tap()
  await screen.getByRole('button', 'Intro').tap()
  await expect(screen.getByRole('button', 'Intro')).toBeSelected()
  await screen.getByTestId('text-template-tab-all').tap()
  await expect(screen.getByTestId('text-template-impact')).toBeSelected()

  await screen.getByTestId('text-template-tab-mine').tap()
  await screen.getByRole('button', 'Intro options').tap()
  await screen.getByText('Rename template').tap()
  await screen.getByRole('textbox', 'Template name').fill('Outro')
  await screen.getByRole('button', 'Save').tap()
  await expect(screen.getByRole('button', 'Outro')).toBeVisible()
  await screen.getByRole('button', 'Outro options').tap()
  await screen.getByText('Delete template').tap()
  await expect(screen.getByText('Delete “Outro”?')).toBeVisible()
  await screen.getByRole('button', 'Delete').tap()
  await expect(screen.getByRole('button', 'Outro')).toBeHidden()
  await expect(
    screen.getByText(/^Save the style and animations of this text/)
  ).toBeVisible()

  await screen.getByRole('button', 'Done').tap()
  await screen.getByTestId('tool-text.edit').tap()
  await expect(screen.getByRole('textbox', 'Text')).toHaveValue('Otro')
})

test('starred templates are listed under Favorites', async ({ screen }) => {
  await screen.getByTestId('text-template-tab-favorites').tap()
  await expect(
    screen.getByText('Tap the star on a template to keep it here.')
  ).toBeVisible()
  await screen.getByTestId('text-template-tab-all').tap()
  await screen.getByRole('button', 'Add Impact to favorites').tap()
  await screen.getByTestId('text-template-tab-favorites').tap()
  await expect(screen.getByTestId('text-template-title')).toBeHidden()
  await screen.getByTestId('text-template-impact').tap()
  await expect(screen.getByTestId('text-template-impact')).toBeSelected()
  await screen.getByRole('button', 'Remove Impact from favorites').tap()
  await expect(screen.getByTestId('text-template-impact')).toBeHidden()
})

test('a newer or damaged templates file is reported and kept', async ({
  app,
  device,
  screen,
}) => {
  await screen.getByRole('button', 'Add Impact to favorites').tap()
  await expect
    .poll(async () => appData(device, `cat ${LIBRARY}`))
    .toContain('impact')

  replaceLibrary(device, NEWER)
  await reopenMine(app, device, screen)
  await expect(
    screen.getByText(/were saved by a newer version of Trimo/)
  ).toBeVisible()
  await expect(screen.getByTestId('text-template-save')).toBeHidden()
  expect(appData(device, `cat ${LIBRARY}`)).toBe(NEWER)

  replaceLibrary(device, DAMAGED)
  await reopenMine(app, device, screen)
  await screen.getByTestId('text-template-start-over').tap()
  await expect(screen.getByTestId('text-template-save')).toBeVisible()
  expect(appData(device, 'cat files/text-templates-*.damaged')).toBe(DAMAGED)
})

const LIBRARY = 'files/text-templates.json'
const NEWER = '{"version":3}'
const DAMAGED = '{"version":1'

const replaceLibrary = (device: Device, json: string) =>
  appData(device, `echo ${json.replaceAll('"', '\\"')} > ${LIBRARY}`)

const reopenMine = async (app: App, device: Device, screen: Screen) => {
  await killAndRelaunch(app, device)
  await expect(screen.getByTestId('timecode')).toBeVisible({ timeout: 30_000 })
  await screen.getByTestId('text-template-tab-mine').tap()
}

test('a message bubble can be applied and replaced', async ({ screen }) => {
  await screen.getByTestId('text-template-message').tap()
  await expect(screen.getByTestId('text-template-message')).toBeSelected()
  await screen.getByTestId('text-template-impact').tap()
  await expect(screen.getByTestId('text-template-impact')).toBeSelected()
})

test('the text toolbar selects a duplicate with the same template and words', async ({
  screen,
}) => {
  await screen.getByTestId('text-template-impact').tap()
  await expect(screen.getByTestId('text-template-impact')).toBeSelected()
  await screen.getByRole('button', 'Done').tap()
  await screen.getByTestId('tool-text.duplicate').tap()
  await expect(screen.getByTestId('timecode')).toHaveValue(/^00:03 \//)
  await screen.getByTestId('tool-text.templates').tap()
  await expect(screen.getByTestId('text-template-impact')).toBeSelected()
  await screen.getByRole('button', 'Done').tap()
  await screen.getByTestId('tool-text.edit').tap()
  await expect(screen.getByRole('textbox', 'Text')).toHaveValue('Hola e2e')
})
