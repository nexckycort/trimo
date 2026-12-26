import { test } from '@e2e-dev/mobile'
import { expect } from 'e2e'
import { adb } from './support/adb.ts'
import { box, freshApp, pickSeededMany, SEEDED } from './support/app.ts'

test('dragging a slot onto another swaps their media and keeps the template', async ({
  app,
  device,
  screen,
}) => {
  await freshApp({ app, device, screen })
  await screen.getByText('Templates', { exact: true }).first().tap()
  await screen.getByTestId('template-year-end').tap()
  await pickSeededMany(screen, [SEEDED.a, SEEDED.logo])
  await screen.getByRole('button', 'Next').tap()
  const timecode = screen.getByTestId('timecode')
  await expect(timecode).toBeVisible({ timeout: 30_000 })
  const total = (await timecode.inputValue()).split(' / ')[1]!

  const photo = screen.getByText('A photo fills the whole slot.')
  const strip = screen.getByTestId('trim-strip')
  await screen.getByRole('button', 'Trim').tap()
  await expect(strip).toBeVisible()
  await screen.getByRole('button', SECOND).tap()
  await expect(photo).toBeVisible()

  const from = await box(screen.getByRole('button', FIRST))
  const to = await box(screen.getByRole('button', SECOND))
  const y = Math.round(from.y + from.height / 2)
  const start = Math.round(from.x + from.width / 2)
  const end = Math.round(to.x + to.width / 2)
  adb(
    device,
    'shell',
    [
      `input motionevent DOWN ${start} ${y}`,
      'sleep 0.8',
      `input motionevent MOVE ${Math.round((start + end) / 2)} ${y}`,
      `input motionevent MOVE ${end} ${y}`,
      'sleep 0.3',
      `input motionevent UP ${end} ${y}`,
    ].join('; ')
  )

  await expect(strip).toBeVisible()
  await screen.getByRole('button', FIRST).tap()
  await expect(photo).toBeVisible()
  await expect(timecode).toHaveValue(new RegExp(` / ${total}$`))
})

const FIRST = /^Slot 1, /
const SECOND = /^Slot 2, /
