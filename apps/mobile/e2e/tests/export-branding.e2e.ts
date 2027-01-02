import { execFileSync } from 'node:child_process'
import { test } from '@e2e-dev/mobile'
import { expect } from 'e2e'
import { probe, exportToGallery, pullLatestExport } from './support/exports.ts'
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
  await expect(screen.getByText('Resolution')).toBeVisible()
  await expect(screen.getByRole('switch', 'Trimo watermark')).toBeHidden()
  await screen.getByTestId('export-settings').tap()
  await screen.getByRole('button', 'Close').tap()
  await screen.getByTestId('home-settings').tap()
  const watermark = screen.getByRole('switch', 'Trimo watermark')
  const outro = screen.getByRole('switch', 'Trimo ending')
  await screen.scrollUntilVisible(watermark)
  await expect(watermark).not.toBeChecked()
  await watermark.tap()
  await expect(watermark).toBeChecked()
  await screen.scrollUntilVisible(outro)
  await expect(outro).not.toBeChecked()
  await outro.tap()
  await expect(outro).toBeChecked()
  await screen.getByRole('button', 'Position, Bottom right').tap()
  await screen.getByRole('menuitem', 'Top left').tap()
  await expect(screen.getByRole('button', 'Position, Top left')).toBeVisible()
  await expect(screen.getByLabel('Watermark preview, Top left')).toBeVisible()
  await device.back()
  await screen.getByRole('button', /^\d+\/\d+\/\d+$/).tap()
  await expect(screen.getByTestId('timecode')).toBeVisible()

  await exportToGallery(screen)
  const file = pullLatestExport(device)
  const duration = Number(probe(file, 'format=duration'))
  expect(duration).toBeGreaterThan(minutes! * 60 + seconds! + OUTRO_S - 0.2)
  const mark = execFileSync('ffmpeg', [
    '-v',
    'error',
    '-ss',
    '1',
    '-i',
    file,
    '-frames:v',
    '1',
    '-vf',
    'crop=iw*0.22:ih*0.1:0:0,scale=132:106,format=rgb24',
    '-f',
    'rawvideo',
    '-',
  ])
  const white = mark.filter(
    (value, index) =>
      index % 3 === 0 &&
      value > 220 &&
      mark[index + 1]! > 220 &&
      mark[index + 2]! > 220
  )
  expect(white.length).toBeGreaterThan(50)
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
