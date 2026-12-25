import { execFileSync } from 'node:child_process'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { Device } from '@e2e-dev/mobile'
import { adb } from './adb.ts'

export const pullLatestExport = (device: Device) => {
  const name = adb(device, 'shell', 'ls', '-t', '/sdcard/Movies/Trimo')
    .trim()
    .split('\n')[0]!
  const file = join(mkdtempSync(join(tmpdir(), 'trimo-export-')), 'export.mp4')
  adb(device, 'pull', `/sdcard/Movies/Trimo/${name}`, file)
  return file
}

export const exportedCornerColor = (file: string) => [
  ...execFileSync('ffmpeg', [
    '-v',
    'error',
    '-ss',
    '1',
    '-i',
    file,
    '-frames:v',
    '1',
    '-vf',
    'crop=32:32:0:0,scale=1:1:flags=area+accurate_rnd+full_chroma_int,format=rgb24',
    '-f',
    'rawvideo',
    '-',
  ]),
]
