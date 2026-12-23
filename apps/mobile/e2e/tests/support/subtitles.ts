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
  await expect(async () => {
    if (!(await file.isVisible())) {
      await screen.getByLabel('Show roots').tap({ timeout: 2_000 })
      await screen
        .getByText(/^(Downloads|Descargas)$/)
        .first()
        .tap({ timeout: 2_000 })
    }
    await screen.scrollUntilVisible(file)
  }).toPass({ timeout: 30_000 })
  await expect(async () => {
    if (await file.isVisible()) await file.tap({ timeout: 2_000 })
    await expect(file).toBeHidden({ timeout: 3_000 })
  }).toPass({ timeout: 20_000 })
}
