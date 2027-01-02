import { type Device, test } from '@e2e-dev/mobile'
import { type App, expect, type Screen } from 'e2e'
import { adb, appData, PACKAGE } from './support/adb.ts'
import { freshApp } from './support/app.ts'

const SAVED_CRASH = 'cat no_backup/nexo-native-crash.txt 2>/dev/null || true'
const PENDING_REPORTS = 'cat files/nexo/*queue.json 2>/dev/null || true'

test.beforeEach(freshApp)

test('a native crash is reported the next time the app opens', async ({
  app,
  device,
  screen,
}) => {
  await crash(device)
  await reopen(app, screen)
  await expect
    .poll(() => appData(device, PENDING_REPORTS), { timeout: 20_000 })
    .toContain('SIGSEGV')
  expect(appData(device, PENDING_REPORTS)).toContain('"mechanism":"native"')
  expect(appData(device, SAVED_CRASH)).toBe('')
})

test('with error reports off a native crash is deleted without being sent', async ({
  app,
  device,
  screen,
}) => {
  await screen.getByTestId('home-settings').tap()
  const reports = screen.getByRole('switch', 'Send anonymous error reports')
  await screen.scrollUntilVisible(reports)
  await reports.tap()
  await expect
    .poll(() => appData(device, 'cat files/error-reports.txt || true'))
    .toBe('off')
  await crash(device)
  await reopen(app, screen)
  await expect.poll(() => appData(device, SAVED_CRASH)).toBe('')
  expect(appData(device, PENDING_REPORTS)).not.toContain('SIGSEGV')
})

const crash = async (device: Device) => {
  adb(device, 'shell', `su 0 kill -SEGV $(pidof ${PACKAGE})`)
  await expect
    .poll(() => appData(device, SAVED_CRASH), { timeout: 20_000 })
    .toContain('SIGSEGV')
  await expect
    .poll(() => adb(device, 'shell', `pidof ${PACKAGE} || true`).trim())
    .toBe('')
}

const reopen = async (app: App, screen: Screen) => {
  await app.open()
  await expect(screen.getByRole('button', 'New project')).toBeVisible({
    timeout: 30_000,
  })
}
