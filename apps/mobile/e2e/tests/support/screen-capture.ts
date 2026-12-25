import { execFileSync } from 'node:child_process'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import type { Device } from '@e2e-dev/mobile'
import { PNG } from 'pngjs'

export const captureArea = (
  device: Device,
  area: { x: number; y: number; width: number; height: number },
  name: string
) => {
  const screen = PNG.sync.read(
    execFileSync(
      'adb',
      ['-s', device.unstable_raw.deviceId, 'exec-out', 'screencap', '-p'],
      { maxBuffer: 64 * 1024 * 1024 }
    )
  )
  const crop = new PNG({ width: area.width, height: area.height })
  PNG.bitblt(screen, crop, area.x, area.y, area.width, area.height, 0, 0)
  const file = path.join(
    mkdtempSync(path.join(tmpdir(), 'trimo-e2e-')),
    `${name}.png`
  )
  writeFileSync(file, PNG.sync.write(crop))
  return file
}
