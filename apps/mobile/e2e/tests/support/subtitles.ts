import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { Device } from '@e2e-dev/mobile'
import { expect, type Screen } from 'e2e'
import { adb } from './adb.ts'

export const pushDownload = (
  device: Device,
  name: string,
  content: string | Uint8Array
) => {
  const local = join(mkdtempSync(join(tmpdir(), 'trimo-e2e-')), name)
  writeFileSync(local, content)
  adb(device, 'push', local, `/sdcard/Download/${name}`)
  adb(
    device,
    'shell',
    'content call --uri content://media/ --method scan_volume --arg external_primary'
  )
}

export const pickDownload = async (screen: Screen, name: string) => {
  const file = screen.getByText(name).first()
  const drawer = screen.getByText(/^(Open from|Abrir desde)$/)
  await expect(file.or(screen.getByLabel('Show roots')).first()).toBeVisible({
    timeout: 10_000,
  })
  const attempt = { tapped: false }
  await expect(async () => {
    if (attempt.tapped && !(await file.isVisible())) return
    if (!(await drawer.isVisible()) && !(await file.isVisible())) {
      await screen.getByLabel('Show roots').tap({ timeout: 2_000 })
      await expect(drawer).toBeVisible({ timeout: 2_000 })
    }
    if (await drawer.isVisible())
      await screen
        .getByText(/^(Downloads|Descargas)$/)
        .first()
        .tap({ timeout: 2_000 })
    await expect(drawer).toBeHidden({ timeout: 2_000 })
    await screen.scrollUntilVisible(file)
    attempt.tapped = true
    await file.tap({ timeout: 10_000 })
    await expect(file).toBeHidden({ timeout: 3_000 })
  }).toPass({ timeout: 45_000 })
}
