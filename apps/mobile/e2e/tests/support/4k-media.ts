import { execFileSync } from 'node:child_process'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { Device } from '@e2e-dev/mobile'
import { adb } from './adb.ts'

export const seed4kVideo = (device: Device) => {
  const dir = mkdtempSync(join(tmpdir(), 'trimo-4k-'))
  execFileSync('ffmpeg', [
    '-v',
    'error',
    '-f',
    'lavfi',
    '-i',
    'testsrc2=size=3840x2160:rate=30',
    '-f',
    'lavfi',
    '-i',
    'sine=frequency=660:sample_rate=44100',
    '-t',
    '4',
    '-c:v',
    'libx264',
    '-preset',
    'ultrafast',
    '-crf',
    '30',
    '-g',
    '8',
    '-bf',
    '0',
    '-threads',
    '2',
    '-c:a',
    'aac',
    join(dir, 'source.mp4'),
  ])
  execFileSync('ffmpeg', [
    '-v',
    'error',
    '-i',
    join(dir, 'source.mp4'),
    '-c',
    'copy',
    '-metadata:s:v:0',
    'rotate=90',
    join(dir, 'portrait.mp4'),
  ])
  const target = '/sdcard/Pictures/trimo-e2e-4k.mp4'
  adb(device, 'push', join(dir, 'portrait.mp4'), target)
  adb(device, 'shell', 'touch', '-t', '203001010003.00', target)
  adb(
    device,
    'shell',
    'content call --uri content://media/ --method scan_volume --arg external_primary'
  )
}
