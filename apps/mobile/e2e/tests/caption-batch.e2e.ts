import { type Device, test } from '@e2e-dev/mobile'
import { expect, type Screen } from 'e2e'
import { freshApp } from './support/app.ts'
import { openFixtureProject } from './support/project.ts'
import { openTool } from './support/timeline.ts'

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
    screen.getByTestId('tool-media')
  )
  await openTool(screen, device, screen.getByTestId('tool-text.captionLines'))
  await expect(screen.getByTestId('caption-batch-replace')).toBeVisible()
}

test('find and replace changes one caption in one undo step and respects word boundaries', async ({
  device,
  screen,
}) => {
  await openCaptionLines(device, screen, 'captions')
  const replace = screen.getByTestId('caption-batch-replace')
  const apply = screen.getByTestId('caption-batch-apply')
  const find = screen.getByTestId('caption-batch-find')
  await replace.tap()

  await find.fill('dos')
  await device.dismissKeyboard()
  const replacement = screen.getByTestId('caption-batch-replacement')
  await screen.scrollUntilVisible(replacement)
  await replacement.fill('Segundo')
  await device.dismissKeyboard()
  await screen.scrollUntilVisible(screen.getByText('1 caption will change.'))
  await screen.scrollUntilVisible(apply)
  await apply.tap()
  await screen.scrollUntilVisible(screen.getByText('Segundo.'))
  await expect(screen.getByText('Segundo.')).toBeVisible()
  await expect(screen.getByText('Dos.')).toBeHidden()

  await screen.getByRole('button', 'Undo').tap()
  await screen.scrollUntilVisible(screen.getByText('Dos.'))
  await expect(screen.getByText('Dos.')).toBeVisible()
  await expect(screen.getByText('Segundo.')).toBeHidden()

  await screen.scrollUntilVisible(find, { direction: 'up' })
  await find.fill('un')
  await device.dismissKeyboard()
  await screen.scrollUntilVisible(screen.getByText('0 captions will change.'))
  await screen.scrollUntilVisible(apply)
  await expect(apply).toBeDisabled()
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
  await screen.scrollUntilVisible(
    screen.getByText("Captions already start at 0:00 and can't move earlier.")
  )
  await screen.scrollUntilVisible(apply)
  await expect(apply).toBeDisabled()

  await screen.scrollUntilVisible(offset, { direction: 'up' })
  await offset.fill('500')
  await device.dismissKeyboard()
  await screen.scrollUntilVisible(
    screen.getByText(
      "Captions already reach the end of the video and can't move later."
    )
  )
  await screen.scrollUntilVisible(apply)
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
  await screen.scrollUntilVisible(apply)
  await expect(apply).toBeEnabled()
  await apply.tap()
  await screen.scrollUntilVisible(sync, { direction: 'up' })
  await sync.tap()
  await screen.scrollUntilVisible(later)
  await expect(later).toBeVisible()

  await screen.getByRole('button', 'Undo').tap()
  await screen.scrollUntilVisible(
    screen.getByRole('button', /^Caption at 00:01/)
  )
  await expect(screen.getByRole('button', /^Caption at 00:01/)).toBeVisible()
  await expect(later).toBeHidden()
})
