import { test } from '@e2e-dev/mobile'
import { expect } from 'e2e'
import { box } from './support/app.ts'
import { pixelDifference } from './support/pixels.ts'
import { openFixtureProject } from './support/project.ts'
import { openSavedFixture } from './support/saved-project.ts'
import {
  dragWithoutFling,
  openTool,
  scrubBy,
  selectClipAt,
} from './support/timeline.ts'

for (const scenario of [
  {
    name: 'from the first clip',
    scrub: 0,
    extraScrub: 0,
    selectAt: 0.5,
    timecode: /^00:00 \/ 00:21$/,
  },
  {
    name: 'before a transition',
    scrub: 3.4,
    extraScrub: 0,
    selectAt: 0,
    timecode: /^00:1[123] \/ 00:21$/,
  },
  {
    name: 'inside a transition',
    scrub: 3.4,
    extraScrub: 3.2,
    selectAt: 0.8,
    timecode: /^00:14 \/ 00:21$/,
  },
]) {
  test(`switching clip effects ${scenario.name} keeps video moving through later transitions`, async ({
    app,
    device,
    screen,
  }) => {
    const preserveData = process.env.TRIMO_E2E_PRESERVE_DATA === '1'
    if (!preserveData && !device.unstable_raw.deviceId.startsWith('emulator-'))
      throw new Error(
        'Set TRIMO_E2E_PRESERVE_DATA=1 to test effects on a phone without clearing its projects'
      )
    if (preserveData) await openFixtureProject(device, screen, 'effects')
    if (!preserveData)
      await openSavedFixture({ app, device, screen }, 'effects')
    if (scenario.scrub) {
      await scrubBy(screen, device, scenario.scrub)
      await scrubBy(screen, device, scenario.scrub)
      await scrubBy(screen, device, scenario.scrub)
      await scrubBy(screen, device, scenario.scrub)
    }
    if (scenario.extraScrub) await scrubBy(screen, device, scenario.extraScrub)
    const timecode = screen.getByTestId('timecode')
    await expect(timecode).toHaveValue(scenario.timecode)
    await selectClipAt(screen, device, scenario.selectAt)
    await openTool(screen, device, screen.getByTestId('tool-clip.effects'))
    await screen.getByRole('button', 'Glitch').tap()
    await expect(screen.getByRole('button', 'Glitch')).toBeSelected()
    await screen.getByRole('button', 'VHS').tap()
    await expect(screen.getByRole('button', 'VHS')).toBeSelected()
    const vhs = await box(screen.getByRole('button', 'VHS'))
    dragWithoutFling(
      device,
      { x: vhs.x, y: vhs.y + vhs.height / 2 },
      { x: 80, y: vhs.y + vhs.height / 2 }
    )
    await screen.getByRole('button', 'Sparkle').tap()
    await expect(screen.getByRole('button', 'Sparkle')).toBeSelected()
    await screen.getByRole('button', 'Done').tap()
    const playPastLastCut = async () => {
      await screen.getByRole('button', 'Play').tap()
      await expect(timecode).toHaveValue(/^00:1[89] \/ /, { timeout: 60_000 })
      const picture = await screen
        .getByTestId('preview')
        .screenshot('after-cut')
      const ended = (await timecode.inputValue()).startsWith('00:21')
      return ended ? null : picture
    }
    const before = (await playPastLastCut()) ?? (await playPastLastCut())
    if (!before) throw new Error('Playback ended before each screenshot')
    await expect(timecode).toHaveValue(/^00:2[01] \/ /)
    await expect
      .poll(async () =>
        pixelDifference(
          before,
          await screen.getByTestId('preview').screenshot('moving')
        )
      )
      .toBeGreaterThan(0.005)
    await expect(screen.getByRole('button', 'Play')).toBeVisible({
      timeout: 10_000,
    })
    const ended = await screen.getByTestId('preview').screenshot('ended')
    await screen.getByRole('button', 'Play').tap()
    await expect(timecode).toHaveValue(/^00:0[12] \/ /)
    await screen.getByRole('button', 'Pause').tap()
    await expect(screen.getByRole('button', 'Play')).toBeVisible()
    expect(
      pixelDifference(
        ended,
        await screen.getByTestId('preview').screenshot('replayed')
      )
    ).toBeGreaterThan(0.005)
  })
}
