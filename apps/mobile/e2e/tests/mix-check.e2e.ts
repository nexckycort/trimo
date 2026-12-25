import { type Device, test } from '@e2e-dev/mobile'
import { expect, type Screen } from 'e2e'
import { freshApp } from './support/app.ts'
import { openFixtureProject } from './support/project.ts'
import { openSavedFixture } from './support/saved-project.ts'
import { openTool, scrubBy } from './support/timeline.ts'

const MEASURE_TIMEOUT = 120_000

test.describe('with a short project', () => {
  test.beforeEach(async ({ app, device, screen }) => {
    await openSavedFixture({ app, device, screen }, 'audio-tracks')
  })

  test('the mix check measures the whole project and a loud moment moves the playhead', async ({
    device,
    screen,
  }) => {
    await scrubBy(screen, device, 2)
    const timecode = screen.getByTestId('timecode')
    await openMixCheck(screen, device)
    await analyze(screen)
    await expect(screen.getByText('Integrated loudness')).toBeVisible()
    await expect(screen.getByTestId('mix-integrated')).toHaveText(
      /^[-−]?\d+\.\d LUFS$/
    )
    await screen.scrollUntilVisible(screen.getByTestId('mix-region-0'))
    await screen.getByTestId('mix-region-0').tap()
    await expect(timecode).toHaveValue(/^00:0[01] \//)
  })

  test('changing the mix after a check marks the result as stale', async ({
    device,
    screen,
  }) => {
    await openMixCheck(screen, device)
    await analyze(screen)
    await expect(screen.getByTestId('mix-integrated')).toBeVisible()
    await screen.getByRole('button', 'Done').tap()
    await screen.getByRole('button', 'Mute audio track 2').tap()
    await openMixCheck(screen, device)
    await expect(
      screen.getByText('The mix changed. Analyze it again for current levels.')
    ).toBeVisible()
    await expect(screen.getByTestId('mix-integrated')).toBeHidden()
  })

  test('the loudness target saved from the check is the export default', async ({
    device,
    screen,
  }) => {
    await openMixCheck(screen, device)
    await analyze(screen)
    await screen.scrollUntilVisible(screen.getByLabel(/^−14$/))
    await screen.getByLabel(/^−14$/).tap()
    await screen.scrollUntilVisible(
      screen.getByRole('button', 'Save export preference')
    )
    await screen.getByRole('button', 'Save export preference').tap()
    await expect(
      screen.getByText('Saved. Export will use this setting by default.')
    ).toBeVisible()
    await screen.getByRole('button', 'Done').tap()
    await screen.getByTestId('export-settings').tap()
    const streaming = screen.getByRole('radio', /^Streaming, −14 LUFS/)
    await screen.scrollUntilVisible(streaming)
    await expect(streaming).toBeChecked()
  })
})

const openMixCheck = async (screen: Screen, device: Device) => {
  const mix = screen.getByTestId('tool-audio.mixCheck')
  if (!(await mix.isVisible()))
    await openTool(
      screen,
      device,
      screen.getByTestId('tool-audio'),
      screen.getByTestId('tool-media')
    )
  await openTool(screen, device, mix)
  await expect(screen.getByRole('button', 'Analyze mix')).toBeVisible()
}

const analyze = async (screen: Screen) => {
  await screen.getByRole('button', 'Analyze mix').tap()
  await expect(screen.getByRole('button', 'Analyze again')).toBeVisible({
    timeout: MEASURE_TIMEOUT,
  })
}

test.describe('with a long project', () => {
  test.beforeEach(async ({ app, device, screen }) => {
    await freshApp({ app, device, screen })
    await openFixtureProject(device, screen, 'mix-long')
  })

  test('starting playback stops a running check', async ({
    device,
    screen,
  }) => {
    await openMixCheck(screen, device)
    await screen.getByRole('button', 'Analyze mix').tap()
    await expect(screen.getByRole('button', 'Cancel')).toBeVisible()
    await screen.getByRole('button', 'Play').tap()
    await expect(
      screen.getByText('Mix analysis stopped for playback or export.')
    ).toBeVisible({ timeout: 10_000 })
  })
})
