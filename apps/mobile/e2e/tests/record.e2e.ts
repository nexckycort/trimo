import { test } from '@e2e-dev/mobile'
import { expect } from 'e2e'
import { adb, PACKAGE } from './support/adb.ts'
import { freshApp } from './support/app.ts'

test.beforeEach(async ({ app, device, screen }) => {
  await freshApp({ app, device, screen })
  for (const permission of ['CAMERA', 'RECORD_AUDIO'])
    adb(
      device,
      'shell',
      'pm',
      'grant',
      PACKAGE,
      `android.permission.${permission}`
    )
  await screen.getByRole('button', 'Record').first().tap()
  await expect(screen.getByRole('button', 'Script')).toBeVisible({
    timeout: 30_000,
  })
})

test('the script button opens the script, which keeps what was written', async ({
  device,
  screen,
}) => {
  const script = screen.getByRole('textbox', 'Script')
  await screen.getByRole('button', 'Script').tap()
  await script.tap()
  adb(device, 'shell', 'input', 'text', 'Hola')
  await expect(script).toHaveValue('Hola')
  await expect(async () => {
    if (await script.isVisible()) await device.back()
    await expect(script).toBeHidden({ timeout: 2_000 })
  }).toPass({ timeout: 20_000 })

  await screen.getByRole('button', 'Script').tap()
  await expect(script).toHaveValue('Hola')
})

test('the empty teleprompter opens the script', async ({ screen }) => {
  await screen.getByRole('button', 'Show the teleprompter').tap()
  await screen.getByRole('button', 'Tap to write your script').tap()
  await expect(screen.getByRole('textbox', 'Script')).toBeVisible()
  await expect(screen.getByRole('switch', 'Mirror the text')).toBeVisible()
})
