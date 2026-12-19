import { resolve } from 'node:path'
import type { Device } from '@e2e-dev/mobile'
import { adb } from './adb.ts'

const FIXTURES = resolve(import.meta.dirname, '../../fixtures/media')
const DIR = '/sdcard/Pictures/trimo-e2e'

const SEEDED = [
  { file: 'trimo-e2e-silent.mp4', touched: '202912312359.00' },
  { file: 'trimo-e2e-logo.png', touched: '203001010000.00' },
  { file: 'trimo-e2e-b.mp4', touched: '203001010001.00' },
  { file: 'trimo-e2e-a.mp4', touched: '203001010002.00' },
]

export const seedMedia = (device: Device) => {
  const present = adb(device, 'shell', `ls ${DIR} 2>/dev/null || true`)
  const indexed = adb(
    device,
    'shell',
    `content query --uri content://media/external/file --projection _data --where "_data LIKE '%/Pictures/trimo-e2e/%'"`
  )
  if (
    SEEDED.every(
      (entry) =>
        present.includes(entry.file) && indexed.split(entry.file).length === 2
    )
  )
    return
  adb(
    device,
    'shell',
    `content delete --uri content://media/external/file --where "_data LIKE '%/Pictures/trimo-e2e/%'"; rm -rf ${DIR}; mkdir -p ${DIR}`
  )
  SEEDED.forEach((entry) => {
    adb(device, 'push', resolve(FIXTURES, entry.file), `${DIR}/${entry.file}`)
    adb(device, 'shell', 'touch', '-t', entry.touched, `${DIR}/${entry.file}`)
  })
  adb(
    device,
    'shell',
    'content call --uri content://media/ --method scan_volume --arg external_primary'
  )
}
