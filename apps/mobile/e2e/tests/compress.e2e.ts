import { test } from '@e2e-dev/mobile'
import { expect } from 'e2e'
import { appData } from './support/adb.ts'
import { freshApp, pickSeededMany, SEEDED } from './support/app.ts'

test('compression actions stay reachable with the size controls open', async ({
  app,
  device,
  screen,
}) => {
  await freshApp({ app, device, screen })
  await screen.getByTestId('home-more').tap()
  await screen.getByRole('menuitem', 'Compress video').tap()
  await pickSeededMany(screen, [SEEDED.a])
  await screen.getByText('Size', { exact: true }).tap()
  await expect(screen.getByText('Maximum size per video')).toBeVisible()
  const start = screen.getByRole('button', /^Compress$/)
  await screen.scrollUntilVisible(start)
  await start.tap()
  await expect(screen.getByText('Saved to gallery')).toBeVisible({
    timeout: 60_000,
  })
  const copies = () =>
    appData(device, 'find cache/ImagePicker -type f 2>/dev/null | wc -l')
  expect(copies()).toBe('1')
  await screen.getByRole('button', 'Done').tap()
  await expect(async () => expect(copies()).toBe('0')).toPass({
    timeout: 10_000,
  })
})
