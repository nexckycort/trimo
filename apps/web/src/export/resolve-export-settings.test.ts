import { afterEach, beforeEach, expect, spyOn, test } from 'bun:test'
import { createProject, insertClips, setClipSpeed } from '@trimo/core'
import { resolveExportSettings } from './resolve-export-settings'

const exportSettings = await import('./export-settings')
const spies: { mockRestore: () => void }[] = []

beforeEach(() => {
  spies.push(
    spyOn(exportSettings, 'supportedAudio').mockResolvedValue('aac'),
    spyOn(exportSettings, 'sourceFrameRate').mockResolvedValue(30),
    spyOn(exportSettings, 'supportsVideo').mockResolvedValue(true)
  )
})

afterEach(() => spies.splice(0).forEach((spy) => spy.mockRestore()))

const project = insertClips(
  createProject({ id: 'p', name: 'p', now: 0 }),
  [
    {
      clipId: 'a',
      asset: {
        id: 'a',
        uri: 'media/a.mp4',
        kind: 'video',
        durationUs: 2_000_000,
        width: 1920,
        height: 1080,
      },
    },
  ],
  0
)

test('rejects a frame rate the project cannot export', async () => {
  await expect(
    resolveExportSettings(project, { fps: 25 })
  ).rejects.toMatchObject({
    code: 'unsupported_export',
    hint: 'Choose one of 24, 30 fps',
  })
  expect(await resolveExportSettings(project, { fps: 24 })).toMatchObject({
    fps: 24,
  })
})

test('rejects a resolution larger than the project can export', async () => {
  const small = insertClips(
    createProject({ id: 's', name: 's', now: 0 }),
    [
      {
        clipId: 's',
        asset: {
          id: 's',
          uri: 'media/s.mp4',
          kind: 'video',
          durationUs: 2_000_000,
          width: 360,
          height: 640,
        },
      },
    ],
    0
  )
  await expect(
    resolveExportSettings(small, { resolution: 2160 })
  ).rejects.toMatchObject({
    code: 'unsupported_export',
    message: 'This project cannot export at 2160p',
    hint: 'Choose one of 480, 720, 1080',
  })
  expect(
    (await resolveExportSettings(small, { resolution: 720 })).resolution
  ).toMatchObject({ shortSide: 720, width: 720, height: 1280 })
})

test('rejects audio only for a sped-up clip instead of exporting video', async () => {
  await expect(
    resolveExportSettings(setClipSpeed(project, 'a', 2), { audioOnly: true })
  ).rejects.toMatchObject({ code: 'unsupported_export' })
  expect(
    await resolveExportSettings(project, { audioOnly: true })
  ).toMatchObject({ audioOnly: true })
})
