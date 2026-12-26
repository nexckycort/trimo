import { execFileSync } from 'node:child_process'
import { test } from '@e2e-dev/mobile'
import { expect } from 'e2e'
import { pullLatestExport } from './support/exports.ts'
import { openSeededProject } from './support/saved-project.ts'

test('the watermark and the Trimo ending are off until turned on, and the ending adds its card', async ({
  app,
  device,
  screen,
}) => {
  await openSeededProject({ app, device, screen })
  const [minutes, seconds] = (await screen.getByTestId('timecode').inputValue())
    .split(' / ')[1]!
    .split(':')
    .map(Number)

  await screen.getByTestId('export-settings').tap()
  const watermark = screen.getByRole('switch', 'Trimo watermark')
  const outro = screen.getByRole('switch', 'Trimo ending')
  await screen.scrollUntilVisible(watermark)
  await expect(watermark).not.toBeChecked()
  await watermark.tap()
  await expect(watermark).toBeChecked()
  const top = screen.getByLabel(/^Top$/)
  await screen.scrollUntilVisible(top)
  await top.tap()
  await screen.getByLabel(/^Left$/).tap()
  await screen.scrollUntilVisible(outro)
  await expect(outro).not.toBeChecked()
  await outro.tap()
  await expect(outro).toBeChecked()
  await screen.getByTestId('export-settings').tap()

  await screen.getByTestId('export-start').tap()
  await expect(screen.getByText('Saved to gallery')).toBeVisible({
    timeout: 90_000,
  })
  const file = pullLatestExport(device)
  const duration = Number(
    execFileSync(
      'ffprobe',
      [
        '-v',
        'error',
        '-show_entries',
        'format=duration',
        '-of',
        'default=nw=1:nk=1',
        file,
      ],
      { encoding: 'utf8' }
    )
  )
  expect(duration).toBeGreaterThan(minutes! * 60 + seconds! + OUTRO_S - 0.2)
  const corner = [
    ...execFileSync('ffmpeg', [
      '-v',
      'error',
      '-sseof',
      '-0.5',
      '-i',
      file,
      '-frames:v',
      '1',
      '-vf',
      'crop=64:64:0:0,scale=1:1:flags=area,format=rgb24',
      '-f',
      'rawvideo',
      '-',
    ]),
  ]
  expect(Math.max(...corner)).toBeLessThan(BLACK)
})

const OUTRO_S = 2
const BLACK = 24
