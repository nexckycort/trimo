import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { type Device, test } from '@e2e-dev/mobile'
import { expect, type Screen } from 'e2e'
import { adb } from './support/adb.ts'
import { createProject, freshApp, SEEDED } from './support/app.ts'
import { seedStereoVideo } from './support/audio-media.ts'
import { probe } from './support/exports.ts'
import { openTool, selectClipAt } from './support/timeline.ts'

const analyzeAudibleMix = async (screen: Screen, device: Device) => {
  const mix = screen.getByTestId('tool-audio.mixCheck')
  if (!(await mix.isVisible()))
    await openTool(screen, device, screen.getByTestId('tool-audio'))
  await openTool(screen, device, mix)
  await screen.getByRole('button', 'Analyze mix').tap()
  await expect(screen.getByTestId('mix-integrated')).toHaveText(
    /^[-−]?\d+\.\d LUFS$/,
    { timeout: 60_000 }
  )
}

const latestWav = (device: Device) =>
  /^Row: 0 _display_name=(.+\.wav)$/im.exec(
    adb(
      device,
      'shell',
      `content query --uri content://media/external/downloads --projection _display_name --where "relative_path LIKE 'Download/Trimo%' AND _display_name LIKE '%.wav'" --sort "_id DESC"`
    )
  )?.[1]

test('a stereo first clip can be measured and exported as a six-second stereo WAV', async ({
  app,
  device,
  screen,
}) => {
  await freshApp({ app, device, screen })
  seedStereoVideo(device, 'trimo-e2e-mix-stereo', '256k', '203001010007.00')
  await createProject(screen, [/Jan 1, 2030,? 12:07(?::00)? AM/])
  await analyzeAudibleMix(screen, device)
  await screen.getByRole('button', 'Done').tap()

  const previous = latestWav(device)
  await screen.getByTestId('export-settings').tap()
  await screen.getByRole('radio', 'Audio').tap()
  await screen.getByLabel(/^WAV$/).tap()
  await screen.getByTestId('export-start').tap()
  await expect(screen.getByText('Saved to Downloads')).toBeVisible({
    timeout: 60_000,
  })
  const name = latestWav(device)
  if (!name || name === previous) throw new Error('No new WAV in Downloads')
  const dir = mkdtempSync(join(tmpdir(), 'trimo-mix-'))
  const file = join(dir, 'mix.wav')
  try {
    adb(device, 'pull', `/sdcard/Download/Trimo/${name}`, file)
    expect(probe(file, 'stream=codec_name')).toBe('pcm_s16le')
    expect(probe(file, 'stream=channels')).toBe('2')
    expect(probe(file, 'stream=sample_rate')).toBe('48000')
    expect(Number(probe(file, 'format=duration'))).toBeCloseTo(6, 1)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('mix analysis still measures extracted audio after the last main clip is deleted', async ({
  app,
  device,
  screen,
}) => {
  await freshApp({ app, device, screen })
  await createProject(screen, [SEEDED.a])
  await selectClipAt(screen, device, 0.5)
  await openTool(screen, device, screen.getByTestId('tool-clip.extractAudio'))
  await expect(screen.getByTestId('tool-audio.split')).toBeVisible()
  await device.back()
  await selectClipAt(screen, device, 0.5)
  await screen.getByTestId('tool-clip.delete').tap()
  await expect(screen.getByTestId('timecode')).toHaveValue('00:00 / 00:00')
  await analyzeAudibleMix(screen, device)
})
