import { type Device, test } from '@e2e-dev/mobile'
import { expect, type Locator, type Screen } from 'e2e'
import { density } from './support/adb.ts'
import { box, freshApp } from './support/app.ts'
import { openFixtureProject } from './support/project.ts'
import { dragWithoutFling, openTool } from './support/timeline.ts'

const SHEET_RISE_DP = 260

test.beforeEach(async ({ app, device, screen }) => {
  await freshApp({ app, device, screen })
})

const openCaptionLines = async (
  device: Device,
  screen: Screen,
  fixture: 'captions' | 'captions-short'
) => {
  await openFixtureProject(device, screen, fixture)
  await openTool(
    screen,
    device,
    screen.getByTestId('tool-text'),
    screen.getByTestId('tool-edit')
  )
  await openTool(screen, device, screen.getByTestId('tool-text.captionLines'))
  const heading = screen.getByRole('heading', 'Lines')
  const resting = await settledY(heading)
  const risen = resting - (SHEET_RISE_DP / 2) * density(device)
  await expect(async () => {
    const title = await box(heading)
    if (title.y > risen)
      dragWithoutFling(
        device,
        {
          x: Math.round(title.x + title.width / 2),
          y: Math.round(title.y + title.height / 2),
        },
        {
          x: Math.round(title.x + title.width / 2),
          y: Math.round(
            title.y + title.height / 2 - SHEET_RISE_DP * density(device)
          ),
        }
      )
    await expect
      .poll(async () => (await box(heading)).y, { timeout: 3_000 })
      .toBeLessThan(risen)
  }).toPass({ timeout: 30_000 })
  await expect(screen.getByTestId('caption-batch-replace')).toBeVisible()
}

test('find and replace changes one caption in one undo step and respects word boundaries', async ({
  device,
  screen,
}) => {
  await openCaptionLines(device, screen, 'captions')
  const replace = screen.getByTestId('caption-batch-replace')
  await replace.tap()

  await screen.getByTestId('caption-batch-find').fill('dos')
  await device.dismissKeyboard()
  await screen.getByTestId('caption-batch-replacement').fill('Segundo')
  await device.dismissKeyboard()
  await expect(screen.getByText('1 caption will change.')).toBeVisible()
  await screen.getByTestId('caption-batch-apply').tap()
  await replace.tap()
  await expect(screen.getByText('Segundo.')).toBeVisible()
  await expect(screen.getByText('Dos.')).toBeHidden()

  await screen.getByRole('button', 'Undo').tap()
  await expect(screen.getByText('Dos.')).toBeVisible()
  await expect(screen.getByText('Segundo.')).toBeHidden()

  await replace.tap()
  await screen.getByTestId('caption-batch-find').fill('un')
  await device.dismissKeyboard()
  await expect(screen.getByText('0 captions will change.')).toBeVisible()
  await expect(screen.getByTestId('caption-batch-apply')).toBeDisabled()
})

test('shifting the timing is limited by the first and last caption', async ({
  device,
  screen,
}) => {
  await openCaptionLines(device, screen, 'captions')
  await screen.getByTestId('caption-batch-sync').tap()
  const offset = screen.getByTestId('caption-shift-offset')
  const apply = screen.getByTestId('caption-shift-apply')

  await offset.fill('-250')
  await device.dismissKeyboard()
  await expect(
    screen.getByText("Captions already start at 0:00 and can't move earlier.")
  ).toBeVisible()
  await expect(apply).toBeDisabled()

  await offset.fill('500')
  await device.dismissKeyboard()
  await expect(
    screen.getByText(
      "Captions already reach the end of the video and can't move later."
    )
  ).toBeVisible()
  await expect(apply).toBeDisabled()
})

test('a shift that fits moves the captions and one undo puts them back', async ({
  device,
  screen,
}) => {
  await openCaptionLines(device, screen, 'captions-short')
  const sync = screen.getByTestId('caption-batch-sync')
  const later = screen.getByRole('button', /^Caption at 00:02/)
  await sync.tap()
  const apply = screen.getByTestId('caption-shift-apply')

  await screen.getByTestId('caption-shift-offset').fill('500')
  await device.dismissKeyboard()
  await expect(apply).toBeEnabled()
  await apply.tap()
  await sync.tap()
  await expect(later).toBeVisible()

  await screen.getByRole('button', 'Undo').tap()
  await expect(screen.getByRole('button', /^Caption at 00:01/)).toBeVisible()
  await expect(later).toBeHidden()
})

const settledY = async (locator: Locator) => {
  let last = -1
  await expect
    .poll(async () => {
      const y = (await box(locator)).y
      const settled = y === last
      last = y
      return settled
    })
    .toBe(true)
  return last
}
