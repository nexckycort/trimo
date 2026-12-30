import { type Device, test } from '@e2e-dev/mobile'
import { expect, type Screen } from 'e2e'
import { clearLog } from './support/adb.ts'
import { openFixtureProject } from './support/project.ts'
import { openSeededProject } from './support/saved-project.ts'
import {
  openTool,
  scrubBy,
  selectAudioAt,
  selectClipAt,
} from './support/timeline.ts'

test.beforeEach(async ({ app, device, screen }) => {
  await openSeededProject({ app, device, screen })
})

test('a clip can enhance its voice and reduce its noise', async ({
  device,
  screen,
}) => {
  await selectClipAt(screen, device, 0.5)
  await openTool(screen, device, screen.getByTestId('tool-clip.cleanup'))
  const enhance = screen.getByRole('switch', 'Enhance voice')
  await expect(enhance).toBeVisible()
  await enhance.tap()
  await expect(enhance).toBeChecked()
  await expect(screen.getByRole('slider', /^Noise reduction/)).toBeVisible()
  await screen.getByRole('button', 'Undo').tap()
  await expect(enhance).not.toBeChecked()
})

test('extracted audio can lower itself under voices and undo the change', async ({
  device,
  screen,
}) => {
  await extractAudio(screen, device)
  await openTool(screen, device, screen.getByTestId('tool-audio.cleanup'))
  const duck = screen.getByRole('switch', 'Lower under voices')
  await duck.tap()
  await expect(duck).toBeChecked()
  await screen.scrollUntilVisible(screen.getByRole('slider', /^Amount/))
  await screen.scrollUntilVisible(screen.getByRole('slider', /^Attack/))
  await screen.scrollUntilVisible(screen.getByRole('slider', /^Release/))
  await expect(screen.getByText('Listening to the voices…')).toBeHidden({
    timeout: 30_000,
  })
  await expect(
    screen.getByText('Could not read the audio of a voice.')
  ).toBeHidden()
  await screen.getByRole('button', 'Undo').tap()
  await expect(duck).not.toBeChecked()
  await expect(screen.getByRole('slider', /^Amount/)).toBeHidden()
})

test('a voice that cannot be read is reported again in a second project with the same audio', async ({
  device,
  screen,
}) => {
  await expectUnreadableVoice(screen, device, 'voice-failure')
  await expectUnreadableVoice(screen, device, 'voice-failure-copy')
  clearLog(device)
})

const expectUnreadableVoice = async (
  screen: Screen,
  device: Device,
  fixture: 'voice-failure' | 'voice-failure-copy'
) => {
  await openFixtureProject(device, screen, fixture)
  await scrubBy(screen, device, 3)
  await selectAudioAt(screen, device, 0)
  await openTool(screen, device, screen.getByTestId('tool-audio.cleanup'))
  await expect(screen.getByRole('switch', 'Lower under voices')).toBeChecked()
  await expect(() =>
    screen.scrollUntilVisible(
      screen.getByText('Could not read the audio of a voice.')
    )
  ).toPass({ timeout: 30_000 })
}

const extractAudio = async (screen: Screen, device: Device) => {
  await selectClipAt(screen, device, 0.5)
  await openTool(screen, device, screen.getByTestId('tool-clip.extractAudio'))
  await expect(screen.getByTestId('tool-audio.delete')).toBeVisible()
}

test('voice filters apply to a video and undo', async ({ device, screen }) => {
  await selectClipAt(screen, device, 0.5)
  await openTool(screen, device, screen.getByTestId('tool-clip.voiceFilters'))
  const phone = screen.getByTestId('voice-filter-phone')
  await phone.tap()
  await expect(phone).toBeSelected()
  await screen.getByRole('button', 'Undo').tap()
  await expect(screen.getByTestId('voice-filter-original')).toBeSelected()
})

test('extracted audio can switch back to original', async ({
  device,
  screen,
}) => {
  await extractAudio(screen, device)
  await openTool(screen, device, screen.getByTestId('tool-audio.voiceFilters'))
  const clear = screen.getByTestId('voice-filter-clear')
  await clear.tap()
  await expect(clear).toBeSelected()
  const original = screen.getByTestId('voice-filter-original')
  await original.tap()
  await expect(original).toBeSelected()
})
