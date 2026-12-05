import type { Device } from '@e2e-dev/mobile'
import { expect, type Screen } from 'e2e'
import { adb, density } from './adb.ts'

const PX_PER_SECOND = 60
const TRACK_CENTER = 40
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
