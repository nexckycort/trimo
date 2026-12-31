import { test } from '@e2e-dev/mobile'
import { expect } from 'e2e'
import { createProject, freshApp } from './support/app.ts'
import { seedHdrVideo } from './support/hdr-media.ts'

test('a missing HDR extension shows its cause without suggesting a lower resolution', async ({
  app,
  device,
  screen,
}) => {
  await freshApp({ app, device, screen })
  seedHdrVideo(device, 'trimo-e2e-hdr', '203001010006.00')
  await createProject(screen, [/Jan 1, 2030,? 12:06(?::00)? AM/])
  await screen.getByTestId('export-start').tap()
  await expect(screen.getByText('Try again')).toBeVisible({ timeout: 90_000 })
  await expect(screen.getByText(/may not handle/)).toBeHidden()
  await expect(screen.getByTestId('export-error-cause')).toBeVisible()
})
