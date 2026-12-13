import { test } from '@e2e-dev/mobile'
import { expect } from 'e2e'
import { freshApp } from './support/app.ts'
import { openFixtureProject } from './support/project.ts'
import { pickDownload, pushDownload } from './support/subtitles.ts'

const SRT = [
  '1',
  '00:00:00,200 --> 00:00:01,000',
  'Imported one',
  '',
  '2',
  '00:00:01,500 --> 00:00:02,500',
  'Imported two',
  '',
].join('\n')

test.beforeEach(async ({ app, device, screen }) => {
  await freshApp({ app, device, screen })
  pushDownload(device, 'trimo-e2e-subtitles.srt', SRT)
  pushDownload(device, 'trimo-e2e-empty.srt', 'not a subtitle file\n')
  await openFixtureProject(device, screen, 'captions')
  await screen.getByTestId('tool-text').tap()
  await screen.getByTestId('tool-text.captions').tap()
})

test('a subtitle file replaces the captions in one undo step, and an unreadable one says so', async ({
  screen,
}) => {
  const importFile = screen.getByRole('button', 'Import .srt or .vtt')

  await importFile.tap()
  await pickDownload(screen, 'trimo-e2e-empty.srt')
  await expect(
    screen.getByText('This file has no captions Trimo can read.')
  ).toBeVisible({ timeout: 10_000 })
  await screen.getByText('OK').tap()

  await importFile.tap()
  await pickDownload(screen, 'trimo-e2e-subtitles.srt')
  await expect(screen.getByTestId('toast')).toHaveText('2 captions imported', {
    timeout: 10_000,
  })

  await screen.getByRole('button', 'Edit captions').tap()
  await expect(screen.getByText('Imported one')).toBeVisible()
  await expect(screen.getByText('Imported two')).toBeVisible()
  await expect(screen.getByText('Uno.')).toBeHidden()

  await screen.getByRole('button', 'Undo').tap()
  await expect(screen.getByText('Uno.')).toBeVisible()
  await expect(screen.getByText('Imported one')).toBeHidden()
})
