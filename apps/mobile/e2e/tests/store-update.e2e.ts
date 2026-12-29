import { test } from '@e2e-dev/mobile'
import { expect } from 'e2e'
import { wipeAppData } from './support/adb.ts'

if (process.env.TRIMO_STORE_UPDATE === '1') {
  test('postponing a store update survives a restart', async ({
    app,
    device,
    screen,
  }) => {
    wipeAppData(device)
    await app.open()
    const title = screen.getByText('Trimo 99.0.0 is available')
    await expect(title).toBeVisible({ timeout: 30_000 })
    await expect(screen.getByText('Fixed export crashes.')).toBeVisible()
    await expect(screen.getByRole('button', 'Update')).toBeVisible()
    await screen.getByRole('button', 'Later').tap()
    await screen.getByTestId('home-settings').tap()
    await app.restart()
    await screen.getByTestId('home-settings').tap()
    await expect(screen.getByRole('heading', 'Settings')).toBeVisible()
  })
}
