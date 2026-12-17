import { test } from '@e2e-dev/mobile'
import { expect } from 'e2e'
import { adb, PACKAGE } from './support/adb.ts'
import { freshApp } from './support/app.ts'

test.beforeEach(async ({ app, device, screen }) => {
  await freshApp({ app, device, screen })
  await screen.getByRole('tab', 'Settings').tap()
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
  await screen.getByRole('tab', 'Settings').tap()
  await expect(screen.getByRole('button', 'Theme, Dark')).toBeVisible()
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

test('switching the language to Spanish translates the app and back', async ({
  screen,
}) => {
  await screen.getByRole('button', 'Language, English').tap()
  await screen.getByRole('menuitem', 'Español').tap()
  await screen.getByRole('tab', 'Videos').tap({ timeout: 30_000 })
  await expect(screen.getByText('Crea tu primer video')).toBeVisible()
  await screen.getByRole('tab', 'Ajustes').tap()
  await expect(screen.getByRole('button', 'Tema, Sistema')).toBeVisible()
  await screen.getByRole('button', 'Idioma, Español').tap()
  await screen.getByRole('menuitem', 'English').tap()
  await screen.getByRole('tab', 'Settings').tap({ timeout: 30_000 })
  await expect(screen.getByRole('button', 'Language, English')).toBeVisible()
})
