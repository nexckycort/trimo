import { type Device, test } from '@e2e-dev/mobile'
import { expect, type Screen } from 'e2e'
import { createProject, freshApp } from './support/app.ts'
import { openTool, selectClipAt } from './support/timeline.ts'

test.beforeEach(async ({ app, device, screen }) => {
  await freshApp({ app, device, screen })
  await createProject(screen)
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

test('extracted audio can lower itself under voices and measures them once', async ({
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
  await screen.getByRole('button', 'Undo').tap()
  await expect(duck).not.toBeChecked()
  await expect(screen.getByRole('slider', /^Amount/)).toBeHidden()
})

const extractAudio = async (screen: Screen, device: Device) => {
  await selectClipAt(screen, device, 0.5)
  await openTool(screen, device, screen.getByTestId('tool-clip.extractAudio'))
  await expect(screen.getByTestId('tool-audio.cleanup')).toBeVisible()
}
