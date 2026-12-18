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
  await openTool(screen, device, screen.getByTestId('tool-text'))
  await openTool(screen, device, screen.getByTestId('tool-text.captionLines'))
}

test('find and replace changes one caption in one undo step and respects word boundaries', async ({
  device,
  screen,
}) => {
  await openCaptionLines(device, screen, 'captions')
  await screen.getByTestId('caption-batch-replace').tap()

  await screen.getByTestId('caption-batch-find').fill('dos')
  await screen.getByTestId('caption-batch-replacement').fill('Segundo')
  await expect(screen.getByText('1 caption will change.')).toBeVisible()
  await screen.scrollUntilVisible(screen.getByTestId('caption-batch-apply'))
  await screen.getByTestId('caption-batch-apply').tap()
  await expect(screen.getByText('Segundo.')).toBeVisible()
  await expect(screen.getByText('Dos.')).toBeHidden()

  await screen.getByRole('button', 'Undo').tap()
  await expect(screen.getByText('Dos.')).toBeVisible()
  await expect(screen.getByText('Segundo.')).toBeHidden()

  await screen.getByTestId('caption-batch-find').fill('un')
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
  await expect(
    screen.getByText("Captions already start at 0:00 and can't move earlier.")
  ).toBeVisible()
  await expect(apply).toBeDisabled()

  await offset.fill('500')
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
  await screen.getByTestId('caption-batch-sync').tap()
  const apply = screen.getByTestId('caption-shift-apply')

  await screen.getByTestId('caption-shift-offset').fill('500')
  await expect(apply).toBeEnabled()
  await apply.tap()
  await expect(screen.getByRole('button', /^Caption at 00:02/)).toBeVisible()

  await screen.getByRole('button', 'Undo').tap()
  await expect(screen.getByRole('button', /^Caption at 00:01/)).toBeVisible()
})
