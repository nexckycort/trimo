import { execFileSync } from 'node:child_process'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { Device } from '@e2e-dev/mobile'
import { expect, type Screen } from 'e2e'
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

export const exportToGallery = async (screen: Screen, timeout = 90_000) => {
  await screen.getByTestId('export-start').tap()
  await expect(screen.getByText('Saved to gallery')).toBeVisible({ timeout })
}

export const probe = (file: string, entries: string, ...select: string[]) =>
  execFileSync(
    'ffprobe',
    [
      '-v',
      'error',
      ...select,
      '-show_entries',
      entries,
      '-of',
      'default=nw=1:nk=1',
      file,
    ],
    { encoding: 'utf8' }
  ).trim()
