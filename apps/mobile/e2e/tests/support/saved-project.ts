import type { Device } from '@e2e-dev/mobile'
import { type App, expect, type Screen } from 'e2e'
import { adb, appData, PACKAGE, wipeAppData } from './adb.ts'
import { createProject, freshApp } from './app.ts'
import type { Fixture } from './fixture.ts'
import { openFixtureProject } from './project.ts'

type Session = { app: App; device: Device; screen: Screen }

const SAVED = '/data/local/tmp/trimo-e2e-saved'

export const openSeededProject = (session: Session) =>
  openSaved(session, 'seeded', () => createProject(session.screen))

export const openSavedFixture = (session: Session, fixture: Fixture) =>
  openSaved(session, fixture, () =>
    openFixtureProject(session.device, session.screen, fixture)
  )

export const forgetSavedProjects = (device: Device) =>
  adb(device, 'shell', `su 0 rm -rf ${SAVED}`)

const openSaved = async (
  session: Session,
  name: string,
  create: () => Promise<void>
) => {
  const { app, device, screen } = session
  const archive = `${SAVED}/${installId(device)}-${name}.tar`
  if (!canRestore(device, archive)) {
    await freshApp(session)
    await create()
    save(device, archive)
  }
  wipeAppData(device)
  appData(device, `tar -xf ${archive} && chcon -R $(stat -c %C .) .`)
  await app.open()
  await expect(screen.getByTestId('timecode')).toBeVisible({ timeout: 30_000 })
}

const installId = (device: Device) =>
  adb(device, 'shell', 'pm', 'path', PACKAGE)
    .split('\n')[0]!
    .replaceAll(/[^\w]/g, '')

const save = (device: Device, archive: string) => {
  adb(device, 'shell', 'input keyevent KEYCODE_HOME && sleep 1')
  adb(device, 'shell', 'am', 'force-stop', PACKAGE)
  appData(
    device,
    `rm -rf cache code_cache && mkdir -p ${SAVED} && tar -cf ${archive} .`
  )
}

const canRestore = (device: Device, archive: string) => {
  const saved = appData(
    device,
    `[ -f ${archive} ] && echo saved && grep -aoE "content://media/picker[^\\"]+" ${archive} | sort -u || true`
  )
    .split('\n')
    .filter(Boolean)
  const granted = adb(device, 'shell', 'dumpsys', 'activity', 'permissions')
  return (
    saved.includes('saved') &&
    saved.every((line) => line === 'saved' || granted.includes(line))
  )
}
