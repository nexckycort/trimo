import { test } from '@e2e-dev/mobile'
import { expect } from 'e2e'
import { adb, PACKAGE } from './support/adb.ts'
import { box, freshApp } from './support/app.ts'

test.beforeEach(async ({ app, device, screen }) => {
  await freshApp({ app, device, screen })
  await screen.getByTestId('home-settings').tap()
})

test('the theme switches between Light, Dark and System and survives a restart', async ({
  app,
  screen,
}) => {
  await expect(screen.getByRole('button', 'Theme, System')).toBeVisible()
  for (const theme of ['Dark', 'Light', 'System']) {
    await screen.getByRole('button', /^Theme, /).tap()
    await screen.getByRole('menuitem', theme).tap()
    await expect(screen.getByRole('button', `Theme, ${theme}`)).toBeVisible()
  }
  await screen.getByRole('button', /^Theme, /).tap()
  await screen.getByRole('menuitem', 'Dark').tap()
  await app.restart()
  await screen.getByTestId('home-settings').tap()
  await expect(screen.getByRole('button', 'Theme, Dark')).toBeVisible()
})

test('settings open from the home header and Back returns to it', async ({
  screen,
}) => {
  await expect(screen.getByRole('heading', 'Settings')).toBeVisible()
  await screen.getByRole('button', 'Back').tap()
  await expect(screen.getByRole('button', 'New project')).toBeVisible()
})

test('the app shows the version that is installed', async ({
  device,
  screen,
}) => {
  const installed = /versionName=(\S+)/.exec(
    adb(device, 'shell', 'dumpsys', 'package', PACKAGE)
  )?.[1]
  await expect(screen.getByText(`Version ${installed}`)).toBeVisible()
})

test('a store build says so and offers to look for an update', async ({
  screen,
}) => {
  await screen.scrollUntilVisible(screen.getByTestId('settings-update'))
  await expect(screen.getByText('Active OTA')).toBeVisible()
  await expect(screen.getByText('Store version')).toBeVisible()
  await screen.getByTestId('settings-update').tap()
  await expect(
    screen.getByText(
      /^(Trimo is up to date\.|Check your connection and try again\.)$/
    )
  ).toBeVisible({ timeout: 30_000 })
})

test('switching the language to Spanish translates the app and back', async ({
  screen,
}) => {
  await screen.getByRole('button', 'Language, English').tap()
  await screen.getByRole('menuitem', 'Español').tap()
  await expect(screen.getByRole('heading', 'Crea tu primer video')).toBeVisible(
    {
      timeout: 30_000,
    }
  )
  await screen.getByTestId('home-settings').tap()
  await expect(screen.getByRole('button', 'Tema, Sistema')).toBeVisible()
  await screen.getByRole('button', 'Idioma, Español').tap()
  await screen.getByRole('menuitem', 'English').tap()
  await screen.getByTestId('home-settings').tap({ timeout: 30_000 })
  await expect(screen.getByRole('button', 'Language, English')).toBeVisible()
})

test('the help rows line up with the other settings rows and open the feedback form', async ({
  screen,
}) => {
  const themeLabel = await box(screen.getByText('Theme'))
  await screen.scrollUntilVisible(
    screen.getByRole('switch', 'Send anonymous error reports')
  )
  for (const [id, label] of [
    ['settings-suggest', 'Suggest a feature'],
    ['settings-report', 'Report a problem'],
  ] as const) {
    await screen.scrollUntilVisible(screen.getByTestId(id))
    const row = await box(screen.getByTestId(id))
    const text = await box(screen.getByText(label))
    expect(Math.abs(text.x - themeLabel.x)).toBeLessThan(2)
    expect(
      Math.abs(text.y + text.height / 2 - (row.y + row.height / 2))
    ).toBeLessThan(2)
    await screen.getByTestId(id).tap()
    await expect(screen.getByRole('heading', label)).toBeVisible()
    await screen.getByTestId('feedback-close').tap()
  }
})
