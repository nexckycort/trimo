import type { Device } from '@e2e-dev/mobile'
import { expect, type Screen } from 'e2e'
import { adb, density } from './adb.ts'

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
  const box = await screen.getByTestId('timeline').boundingBox()
  if (!box) throw new Error('The timeline is not on screen')
  return {
    x: Math.round(
      box.x + box.width / 2 + seconds * PX_PER_SECOND * density(device)
    ),
    y: Math.round(box.y + laneDp * density(device)),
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
  holdSeconds = 0.4
) => {
  const moves = Array.from({ length: STEPS }, (_, index) => {
    const t = (index + 1) / STEPS
    return `input motionevent MOVE ${Math.round(from.x + (to.x - from.x) * t)} ${Math.round(from.y + (to.y - from.y) * t)}`
  })
  adb(
    device,
    'shell',
    [
      `input motionevent DOWN ${from.x} ${from.y}`,
      ...moves,
      `sleep ${holdSeconds}`,
      `input motionevent UP ${to.x} ${to.y}`,
    ].join(' && ')
  )
}

export const scrubBy = async (
  screen: Screen,
  device: Device,
  seconds: number
) => {
  const box = await screen.getByTestId('timeline').boundingBox()
  if (!box) throw new Error('The timeline is not on screen')
  const distance = Math.round(seconds * PX_PER_SECOND * density(device))
  const y = Math.round(box.y + 4 * density(device))
  const x = Math.round(box.x + box.width / 2)
  const timecode = screen.getByTestId('timecode')
  const before = await timecode.inputValue()
  await expect(async () => {
    if ((await timecode.inputValue()) === before)
      dragWithoutFling(
        device,
        { x: x + distance / 2, y },
        { x: x - distance / 2, y }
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

export const pinchTimeline = async (
  screen: Screen,
  device: Device,
  fromSpanDp: number,
  toSpanDp: number
) => {
  const box = await screen.getByTestId('timeline').boundingBox()
  if (!box) throw new Error('The timeline is not on screen')
  const display = /(\d+)x(\d+)\s*$/.exec(adb(device, 'shell', 'wm', 'size'))
  const width = Number(display?.[1])
  const height = Number(display?.[2])
  const touch =
    /add device \d+: (\S+)\n\s+name:\s+"virtio_input_multi_touch_1"/.exec(
      adb(device, 'shell', 'getevent', '-pl')
    )?.[1]
  if (!touch) throw new Error('The emulator has no multi-touch device')
  const send = (type: number, code: number, value: number) =>
    `sendevent ${touch} ${type} ${code} ${value}`
  const y = Math.round(
    ((box.y + TRACK_CENTER * density(device)) * ABS_MAX) / height
  )
  const fingers = (spanDp: number) =>
    [-1, 1].flatMap((side, slot) => [
      send(3, 47, slot),
      send(
        3,
        53,
        Math.round(
          ((box.x + box.width / 2 + (side * spanDp * density(device)) / 2) *
            ABS_MAX) /
            width
        )
      ),
      send(3, 54, y),
    ])
  const gesture = [
    ...[0, 1].flatMap((slot) => [
      send(3, 47, slot),
      send(3, 57, slot + 1),
      send(3, 48, TOUCH_SIZE),
      send(3, 58, TOUCH_PRESSURE),
    ]),
    ...Array.from({ length: PINCH_STEPS + 1 }, (_, step) => [
      ...fingers(fromSpanDp + ((toSpanDp - fromSpanDp) * step) / PINCH_STEPS),
      send(0, 0, 0),
      'sleep 0.03',
    ]).flat(),
    'sleep 0.3',
    send(3, 47, 0),
    send(3, 57, 4294967295),
    send(3, 47, 1),
    send(3, 57, 4294967295),
    send(0, 0, 0),
  ].join(' && ')
  adb(device, 'shell', `su 0 sh -c '${gesture}'`)
}

export const dragBy = async (screen: Screen, device: Device, dp: number) => {
  const box = await screen.getByTestId('timeline').boundingBox()
  if (!box) throw new Error('The timeline is not on screen')
  const y = Math.round(box.y + 4 * density(device))
  const x = Math.round(box.x + box.width / 2)
  const half = Math.round((dp * density(device)) / 2)
  dragWithoutFling(device, { x: x + half, y }, { x: x - half, y })
}
