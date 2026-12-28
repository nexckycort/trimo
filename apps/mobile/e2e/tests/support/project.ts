import { tmpdir } from 'node:os'
import { resolve } from 'node:path'
import type { Device } from '@e2e-dev/mobile'
import { expect, type Screen } from 'e2e'
import { scanMedia, adb, PACKAGE } from './adb.ts'
import { mediaOptimized } from './app.ts'
import { type Fixture, writeFixture } from './fixture.ts'

const MIME = 'application/vnd.trimo.project'

export const openFixtureProject = async (
  device: Device,
  screen: Screen,
  fixture: Fixture
) => {
  const archive = `trimo-e2e-${fixture}.trimo`
  const local = resolve(tmpdir(), archive)
  await writeFixture(local, fixture)
  await openProjectArchive(device, screen, local, archive)
}

export const openProjectArchive = async (
  device: Device,
  screen: Screen,
  local: string,
  archive: string
) => {
  await openArchiveBeforeOptimization(device, screen, local, archive)
  await mediaOptimized(screen)
}

export const openArchiveBeforeOptimization = (
  device: Device,
  screen: Screen,
  local: string,
  archive: string
) => {
  adb(device, 'push', local, `/sdcard/Download/${archive}`)
  scanMedia(device)
  const id = /_id=(\d+)/.exec(
    adb(
      device,
      'shell',
      `content query --uri content://media/external/file --projection _id --where "_display_name='${archive}'"`
    )
  )?.[1]
  if (!id) throw new Error('The project archive is not in the media store')
  adb(
    device,
    'shell',
    `am start -a android.intent.action.VIEW -d content://media/external/file/${id} -t ${MIME} --grant-read-uri-permission ${PACKAGE}`
  )
  return expect(screen.getByTestId('timecode')).toBeVisible({ timeout: 60_000 })
}
