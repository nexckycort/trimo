import { spawnSync } from 'node:child_process'
import { test } from '@e2e-dev/mobile'
import { expect } from 'e2e'
import { createProject, freshApp } from './support/app.ts'
import { seedStereoVideo } from './support/audio-media.ts'
import { pullLatestExport } from './support/exports.ts'

const CLIPS = [
  {
    bitrate: '256k',
    touched: '203001010004.00',
    item: /Jan 1, 2030,? 12:04(?::00)? AM/,
  },
  {
    bitrate: '64k',
    touched: '203001010005.00',
    item: /Jan 1, 2030,? 12:05(?::00)? AM/,
  },
]

for (const clip of CLIPS)
  test(`a clip with ${clip.bitrate} stereo audio exports with all of its sound`, async ({
    app,
    device,
    screen,
  }) => {
    await freshApp({ app, device, screen })
    seedStereoVideo(
      device,
      `trimo-e2e-stereo-${clip.bitrate}`,
      clip.bitrate,
      clip.touched
    )
    await createProject(screen, [clip.item])
    await screen.getByTestId('export-start').tap()
    await expect(screen.getByText('Saved to gallery')).toBeVisible({
      timeout: 90_000,
    })

    const decoded = spawnSync(
      'ffmpeg',
      [
        '-hide_banner',
        '-i',
        pullLatestExport(device),
        '-vn',
        '-af',
        'silencedetect=noise=-50dB:d=0.1,astats=measure_perchannel=none',
        '-f',
        'null',
        '-',
      ],
      { encoding: 'utf8' }
    )
    expect(decoded.status).toBe(0)
    expect(decoded.stderr).not.toContain('silence_start:')
    expect(
      Number(/Number of samples: (\d+)/.exec(decoded.stderr)?.[1])
    ).toBeGreaterThan(5.8 * 48_000)
  })
