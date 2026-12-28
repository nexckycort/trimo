import { spawn } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { Device } from '@e2e-dev/mobile'
import { expect, type Locator, type Screen } from 'e2e'
import { adb, density } from './adb.ts'
import { box } from './app.ts'

const PX_PER_SECOND = 60
const TRACK_CENTER = 58
const STEPS = 8

type Point = { x: number; y: number }

export const timelinePoint = async (
  screen: Screen,
  device: Device,
  seconds: number,
  laneDp = TRACK_CENTER
) => {
  const frame = await box(screen.getByTestId('timeline'))
  return {
    x: Math.round(
      frame.x + frame.width / 2 + seconds * PX_PER_SECOND * density(device)
    ),
    y: Math.round(frame.y + laneDp * density(device)),
  }
}

export const tapTimeline = async (
  screen: Screen,
  device: Device,
  seconds: number,
  laneDp = TRACK_CENTER
) => screen.tapAt(await timelinePoint(screen, device, seconds, laneDp))

export const dragWithoutFling = (
  device: Device,
  from: Point,
  to: Point,
  holdSeconds = 0.4,
  steps = STEPS
) => adb(device, 'shell', dragScript(from, to, holdSeconds, steps))

export const holdDrag = (
  device: Device,
  from: Point,
  to: Point,
  holdSeconds: number
) => {
  const drag = spawn('adb', [
    '-s',
    device.unstable_raw.deviceId,
    'shell',
    dragScript(from, to, holdSeconds),
  ])
  const state = { held: true }
  const released = new Promise<void>((resolve) =>
    drag.on('exit', () => {
      state.held = false
      resolve()
    })
  )
  return { isHeld: () => state.held, released }
}

export const dragScript = (
  from: Point,
  to: Point,
  holdSeconds: number,
  steps = STEPS
) =>
  [
    `input motionevent DOWN ${from.x} ${from.y}`,
    ...Array.from({ length: steps }, (_, index) => {
      const t = (index + 1) / steps
      return `input motionevent MOVE ${Math.round(from.x + (to.x - from.x) * t)} ${Math.round(from.y + (to.y - from.y) * t)}`
    }),
    `sleep ${holdSeconds}`,
    `input motionevent UP ${to.x} ${to.y}`,
  ].join(' && ')

export const scrubBy = async (
  screen: Screen,
  device: Device,
  seconds: number,
  holdSeconds?: number
) => {
  const frame = await box(screen.getByTestId('timeline'))
  const distance = Math.round(seconds * PX_PER_SECOND * density(device))
  const y = Math.round(frame.y + 4 * density(device))
  const x = Math.round(frame.x + frame.width / 2)
  const timecode = screen.getByTestId('timecode')
  const before = await timecode.inputValue()
  await expect(async () => {
    if ((await timecode.inputValue()) === before)
      dragWithoutFling(
        device,
        { x: x + distance / 2, y },
        { x: x - distance / 2, y },
        holdSeconds
      )
    await expect(timecode).not.toHaveValue(before, { timeout: 2_000 })
  }).toPass({ timeout: 20_000 })
}

export const dragTimeline = async (
  screen: Screen,
  device: Device,
  fromSeconds: number,
  toSeconds: number,
  laneDp = TRACK_CENTER
) =>
  dragWithoutFling(
    device,
    await timelinePoint(screen, device, fromSeconds, laneDp),
    await timelinePoint(screen, device, toSeconds, laneDp)
  )

export const cutOutMiddle = async (screen: Screen, device: Device) => {
  const timecode = screen.getByTestId('timecode')
  await selectClipAt(screen, device, 0.5)
  await scrubBy(screen, device, 2.5)
  await screen.getByTestId('tool-clip.split').tap()
  await selectClipAt(screen, device, 0.5)
  await screen.getByTestId('tool-clip.delete').tap()
  await expect(timecode).toHaveValue(/ \/ 00:0[4-7]$/)
  return (await timecode.inputValue()).split(' / ')[1]!
}

export const selectClipAt = async (
  screen: Screen,
  device: Device,
  seconds: number
) => {
  const split = screen.getByTestId('tool-clip.split')
  await expect(async () => {
    if (!(await split.isVisible())) await tapTimeline(screen, device, seconds)
    await expect(split).toBeVisible({ timeout: 3_000 })
  }).toPass({ timeout: 20_000 })
}

const ABS_MAX = 32767
const PINCH_STEPS = 14
const TOUCH_SIZE = 6
const TOUCH_PRESSURE = 512
const PINCH_DIR = '/data/local/tmp/trimo-pinch'

export const pinchTimeline = async (
  screen: Screen,
  device: Device,
  fromSpanDp: number,
  toSpanDp: number
) => {
  const frame = await box(screen.getByTestId('timeline'))
  const display = /(\d+)x(\d+)\s*$/.exec(adb(device, 'shell', 'wm', 'size'))
  const width = Number(display?.[1])
  const height = Number(display?.[2])
  const touch =
    /add device \d+: (\S+)\n\s+name:\s+"virtio_input_multi_touch_1"/.exec(
      adb(device, 'shell', 'getevent', '-pl')
    )?.[1]
  if (!touch) throw new Error('The emulator has no multi-touch device')
  const y = Math.round(
    ((frame.y + TRACK_CENTER * density(device)) * ABS_MAX) / height
  )
  const fingers = (spanDp: number) =>
    [-1, 1].flatMap((side, slot) => [
      inputEvent(3, 47, slot),
      inputEvent(
        3,
        53,
        Math.round(
          ((frame.x + frame.width / 2 + (side * spanDp * density(device)) / 2) *
            ABS_MAX) /
            width
        )
      ),
      inputEvent(3, 54, y),
    ])
  const down = [0, 1].flatMap((slot) => [
    inputEvent(3, 47, slot),
    inputEvent(3, 57, slot + 1),
    inputEvent(3, 48, TOUCH_SIZE),
    inputEvent(3, 58, TOUCH_PRESSURE),
  ])
  const steps = Array.from({ length: PINCH_STEPS + 1 }, (_, step) =>
    Buffer.concat([
      ...(step === 0 ? down : []),
      ...fingers(fromSpanDp + ((toSpanDp - fromSpanDp) * step) / PINCH_STEPS),
      inputEvent(0, 0, 0),
    ])
  )
  const up = Buffer.concat(
    [0, 1].flatMap((slot) => [inputEvent(3, 47, slot), inputEvent(3, 57, -1)])
  )
  const dir = mkdtempSync(join(tmpdir(), 'trimo-pinch-'))
  ;[...steps, Buffer.concat([up, inputEvent(0, 0, 0)])].forEach(
    (events, index) => writeFileSync(join(dir, `${index}`), events)
  )
  adb(device, 'shell', 'rm', '-rf', PINCH_DIR)
  adb(device, 'push', `${dir}/.`, PINCH_DIR)
  rmSync(dir, { recursive: true })
  adb(
    device,
    'shell',
    `su 0 sh -c 'for i in $(seq 0 ${PINCH_STEPS}); do cat ${PINCH_DIR}/$i > ${touch}; sleep 0.02; done; sleep 0.3; cat ${PINCH_DIR}/${PINCH_STEPS + 1} > ${touch}'`
  )
}

const inputEvent = (type: number, code: number, value: number) => {
  const event = Buffer.alloc(24)
  event.writeUInt16LE(type, 16)
  event.writeUInt16LE(code, 18)
  event.writeInt32LE(value, 20)
  return event
}

export const dragBy = async (screen: Screen, device: Device, dp: number) => {
  const frame = await box(screen.getByTestId('timeline'))
  const y = Math.round(frame.y + 4 * density(device))
  const x = Math.round(frame.x + frame.width / 2)
  const half = Math.round((dp * density(device)) / 2)
  dragWithoutFling(device, { x: x + half, y }, { x: x - half, y })
}

export const openTool = async (
  screen: Screen,
  device: Device,
  tool: Locator,
  row: Locator = screen.getByTestId('tool-bar')
) => {
  const width = (await box(screen.getByTestId('timeline'))).width
  const swipe = { y: 0, tries: 0 }
  await expect(async () => {
    if (!(await tool.isVisible())) {
      if (await row.isVisible()) {
        const area = await box(row)
        swipe.y = Math.round(area.y + area.height / 2)
      }
      const quick = swipe.tries === 0
      swipe.tries += 1
      dragWithoutFling(
        device,
        { x: Math.round(width * (quick ? 0.9 : 0.8)), y: swipe.y },
        { x: Math.round(width * (quick ? 0.2 : 0.25)), y: swipe.y },
        quick ? 0.15 : 0.4,
        quick ? 3 : STEPS
      )
    }
    await expect(tool).toBeVisible({ timeout: 1_000 })
    expect((await box(tool)).x).toBe((await box(tool)).x)
  }).toPass({ timeout: 40_000 })
  await tool.tap()
}

export const selectAudioAt = async (
  screen: Screen,
  device: Device,
  seconds: number
) => {
  const split = screen.getByTestId('tool-audio.split')
  await expect(async () => {
    if (!(await split.isVisible()))
      await tapTimeline(screen, device, seconds, AUDIO_LANE)
    await expect(split).toBeVisible({ timeout: 3_000 })
  }).toPass({ timeout: 20_000 })
}

export const AUDIO_LANE = 140

export const addFadeAtCut = async (screen: Screen, device: Device) => {
  await scrubBy(screen, device, 2)
  await selectClipAt(screen, device, 0.5)
  await screen.getByTestId('tool-clip.split').tap()
  await device.back()
  await expect(screen.getByTestId('tool-media')).toBeVisible()
  await tapTimeline(screen, device, 0)
  await expect(screen.getByRole('heading', 'Transition')).toBeVisible()
  await screen.getByRole('button', 'Fade').tap()
  await expect(screen.getByRole('button', 'Fade')).toBeSelected()
  await device.back()
}
