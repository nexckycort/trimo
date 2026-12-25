import { test } from '@e2e-dev/mobile'
import { expect } from 'e2e'
import { adb, appData } from './support/adb.ts'
import {
  createProject,
  freshApp,
  killAndRelaunch,
  pickSeeded,
  SEEDED,
} from './support/app.ts'
import { forgetSavedProjects } from './support/saved-project.ts'

const GALLERY = '/sdcard/Pictures/trimo-e2e'

test('a project points at the gallery and says when a video was deleted from it', async ({
  app,
  device,
  screen,
}) => {
  await freshApp({ app, device, screen })
  await createProject(screen)
  expect(appData(device, 'ls files/media 2>/dev/null | wc -l')).toBe('0')

  await killAndRelaunch(app, device)
  await expect(screen.getByTestId('timecode')).toHaveValue(/ \/ 00:08$/, {
    timeout: 30_000,
  })
  await expect(screen.getByText(/deleted from your gallery/)).toBeHidden()

  forgetSavedProjects(device)
  adb(device, 'shell', 'input', 'keyevent', 'KEYCODE_HOME')
  adb(
    device,
    'shell',
    `content delete --uri content://media/external/file --where "_data LIKE '%/trimo-e2e-b.mp4'"; rm -f ${GALLERY}/trimo-e2e-b.mp4`
  )
  await app.open()
  await expect(screen.getByText(/deleted from your gallery/)).toBeVisible({
    timeout: 30_000,
  })
  await screen.getByTestId('export-start').tap()
  await expect(
    screen.getByText('Media missing from your gallery')
  ).toBeVisible()
  await screen.getByRole('button', /^OK$/i).tap()

  await screen.getByText(/deleted from your gallery/).tap()
  await pickSeeded(screen, SEEDED.a)
  await expect(screen.getByText(/deleted from your gallery/)).toBeHidden({
    timeout: 30_000,
  })
  await expect(screen.getByTestId('tool-clip.split')).toBeVisible()
  await expect(screen.getByTestId('timecode')).toHaveValue(/^00:04 \//)
  expect(adb(device, 'shell', `ls ${GALLERY}`)).toContain('trimo-e2e-a.mp4')
})
