import type { Device } from '@e2e-dev/mobile'
import { type App, expect, type Screen } from 'e2e'
import { adb, appData, PACKAGE } from './adb.ts'
import { createProject, freshApp, SAVED_PROJECT } from './app.ts'

export const openSeededProject = async ({
  app,
  device,
  screen,
}: {
  app: App
  device: Device
  screen: Screen
}) => {
  if (!savedProjectKeepsGalleryAccess(device)) {
    await freshApp({ app, device, screen })
    await createProject(screen)
    save(device)
  }
  restore(device)
  await app.open()
  await expect(screen.getByTestId('timecode')).toHaveValue('00:00 / 00:08', {
    timeout: 30_000,
  })
}

const save = (device: Device) => {
  adb(device, 'shell', 'input keyevent KEYCODE_HOME && sleep 1')
  adb(device, 'shell', 'am', 'force-stop', PACKAGE)
  appData(device, `rm -rf cache code_cache && tar -cf ${SAVED_PROJECT} .`)
}

const restore = (device: Device) => {
  adb(device, 'shell', 'am', 'force-stop', PACKAGE)
  appData(
    device,
    `find . -mindepth 1 -delete; tar -xf ${SAVED_PROJECT} && chcon -R $(stat -c %C .) .`
  )
}

const savedProjectKeepsGalleryAccess = (device: Device) => {
  const media = appData(
    device,
    `grep -aoE "content://media/picker[^\\"]+" ${SAVED_PROJECT} 2>/dev/null | sort -u || true`
  )
    .split('\n')
    .filter(Boolean)
  const granted = adb(device, 'shell', 'dumpsys', 'activity', 'permissions')
  return media.length > 0 && media.every((uri) => granted.includes(uri))
}
