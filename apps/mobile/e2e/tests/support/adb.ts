import { execFileSync } from 'node:child_process'
import type { Device } from '@e2e-dev/mobile'

export const PACKAGE = 'com.vornway.trimo2'

export const adb = (device: Device, ...args: string[]) =>
  execFileSync('adb', ['-s', device.unstable_raw.deviceId, ...args], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  })

export const density = (device: Device) =>
  Number(/(\d+)\s*$/.exec(adb(device, 'shell', 'wm', 'density'))?.[1]) / 160

export const setReadingTime = (device: Device, ms: number) =>
  adb(
    device,
    'shell',
    `settings put secure accessibility_interactive_ui_timeout_ms ${ms}`
  )

export const clearLog = (device: Device) => adb(device, 'logcat', '-c')

export const playbackErrors = (device: Device) =>
  adb(device, 'logcat', '-d', '-s', 'TrimoPreviewView:E')
    .split('\n')
    .filter((line) => line.includes('Playback error')).length

export const latestExportMs = (device: Device) =>
  Number(
    /duration=(\d+)/.exec(
      adb(
        device,
        'shell',
        `content query --uri content://media/external/video/media --projection duration --where "relative_path LIKE 'Movies/Trimo%'" --sort "date_added DESC"`
      )
    )?.[1] ?? 0
  )

export const motionAnalyses = (device: Device) =>
  adb(device, 'logcat', '-d', '-s', 'TrimoMotion:I')
    .split('\n')
    .filter((line) => line.includes(' took ')).length

export const appData = (device: Device, command: string) =>
  adb(
    device,
    'shell',
    `su 0 sh -c 'cd /data/data/${PACKAGE} && ${command}'`
  ).trim()

export const wipeAppData = (device: Device) => {
  adb(device, 'shell', 'am', 'force-stop', PACKAGE)
  appData(device, 'find . -mindepth 1 -delete')
}

export const scanMedia = (device: Device) => {
  adb(
    device,
    'shell',
    'content call --uri content://media/ --method scan_volume --arg external_primary'
  )
}
