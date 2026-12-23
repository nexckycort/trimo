import { execFileSync } from 'node:child_process'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { Device } from '@e2e-dev/mobile'
import { adb } from './adb.ts'

export const seedStereoVideo = (
  device: Device,
  name: string,
  audioBitrate: string,
  touched: string
) => {
  const file = join(mkdtempSync(join(tmpdir(), 'trimo-audio-')), 'video.mp4')
  execFileSync('ffmpeg', [
    '-v',
    'error',
    '-f',
    'lavfi',
    '-i',
    'testsrc2=size=640x360:rate=30',
    '-f',
    'lavfi',
    '-i',
    'anoisesrc=color=pink:sample_rate=48000:amplitude=0.5',
    '-t',
    '6',
    '-c:v',
    'libx264',
    '-preset',
    'ultrafast',
    '-pix_fmt',
    'yuv420p',
    '-c:a',
    'aac',
    '-ac',
    '2',
    '-b:a',
    audioBitrate,
    file,
  ])
  pushVideo(device, file, name, touched)
}

export const pushVideo = (
  device: Device,
  file: string,
  name: string,
  touched: string
) => {
  const target = `/sdcard/Pictures/${name}.mp4`
  adb(device, 'push', file, target)
  adb(device, 'shell', 'touch', '-t', touched, target)
  adb(
    device,
    'shell',
    'content call --uri content://media/ --method scan_volume --arg external_primary'
  )
}
