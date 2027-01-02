import { type Device, test } from '@e2e-dev/mobile'
import { expect } from 'e2e'
import { adb, appData, PACKAGE } from './support/adb.ts'
import { freshApp } from './support/app.ts'

test.beforeEach(async ({ app, device, screen }) => {
  await freshApp({ app, device, screen })
})

test('a new store version is offered until it is postponed', async ({
  app,
  device,
  screen,
}) => {
  await expect(screen.getByTestId('store-update')).toBeHidden()
  publish(device, '99.0.0')
  await app.open()
  const notice = screen.getByTestId('store-update')
  await expect(notice).toBeVisible({ timeout: 30_000 })
  await expect(screen.getByText('New version')).toBeVisible()
  await screen.getByRole('button', 'Later').tap()
  await expect(notice).toBeHidden()

  await app.restart()
  await expect(screen.getByRole('button', 'New project')).toBeVisible({
    timeout: 30_000,
  })
  await expect(notice).toBeHidden()
})

test('updating leaves Trimo for its store listing', async ({
  app,
  device,
  screen,
}) => {
  publish(device, '99.0.0')
  await app.open()
  await expect(screen.getByTestId('store-update')).toBeVisible({
    timeout: 30_000,
  })
  await screen.getByRole('button', 'Update').tap()
  await expect(() => {
    expect(openedListing(device)).toBe(true)
  }).toPass({ timeout: 20_000 })
})

test('the installed version is not offered again', async ({
  app,
  device,
  screen,
}) => {
  publish(device, installedVersion(device))
  await app.open()
  await expect(screen.getByRole('button', 'New project')).toBeVisible({
    timeout: 30_000,
  })
  await expect(screen.getByTestId('store-update')).toBeHidden()
})

const publish = (device: Device, version: string) => {
  adb(device, 'shell', 'input keyevent KEYCODE_HOME && sleep 1')
  adb(device, 'shell', 'am', 'force-stop', PACKAGE)
  const release = Buffer.from(JSON.stringify({ version })).toString('base64')
  appData(
    device,
    `echo ${release} | base64 -d > files/store-update.json && chown $(stat -c %u:%g files) files/store-update.json && chcon $(stat -c %C files) files/store-update.json`
  )
}

const installedVersion = (device: Device) => {
  const version = /versionName=(\S+)/.exec(
    adb(device, 'shell', 'dumpsys', 'package', PACKAGE)
  )?.[1]
  if (!version) throw new Error('Trimo is not installed')
  return version
}

const openedListing = (device: Device) =>
  adb(device, 'shell', 'dumpsys', 'activity', 'activities').includes(
    `dat=https://play.google.com/`
  )
