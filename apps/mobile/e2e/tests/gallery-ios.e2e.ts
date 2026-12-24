import { execFileSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { type Device, test } from '@e2e-dev/mobile'
import { type App, expect, type Screen } from 'e2e'

const BUNDLE = 'com.vornway.trimo'
const FIXTURES = resolve(import.meta.dirname, '../fixtures/media')
const UNAVAILABLE = /is not available in Photos/

const simctl = (device: Device, command: string, ...args: string[]) =>
  execFileSync(
    'xcrun',
    ['simctl', command, device.unstable_raw.deviceId, ...args],
    { encoding: 'utf8' }
  ).trim()

const documents = (device: Device, dir: string) => {
  const path = join(
    simctl(device, 'get_app_container', BUNDLE, 'data'),
    'Documents',
    dir
  )
  return existsSync(path)
    ? readdirSync(path).map((name) => join(path, name))
    : []
}

const projectJson = (device: Device) =>
  documents(device, 'projects')
    .filter((path) => path.endsWith('.json'))
    .map((path) => readFileSync(path, 'utf8'))
    .join('\n')

const pickVideo = async (
  { app, device, screen }: { app: App; device: Device; screen: Screen },
  access: 'grant' | 'revoke'
) => {
  await app.clearState()
  simctl(device, 'addmedia', join(FIXTURES, 'trimo-e2e-a.mp4'))
  simctl(device, 'privacy', access, 'photos', BUNDLE)
  await app.open()
  await screen.getByRole('button', /New project$/).tap({ timeout: 60_000 })
  await screen
    .getByLabel(/^Video/)
    .last()
    .tap({ timeout: 30_000 })
  await screen.getByRole('button', /^(Add|Done)\b/).tap()
  await expect(screen.getByTestId('timecode')).toBeVisible({ timeout: 60_000 })
}

test(
  'a project plays videos from the photo library without copying them',
  { platforms: ['ios'] },
  async ({ app, device, screen }) => {
    await pickVideo({ app, device, screen }, 'grant')
    await expect(async () =>
      expect(projectJson(device)).toContain('ph://')
    ).toPass({ timeout: 30_000 })
    expect(documents(device, 'media')).toEqual([])
    await expect(async () =>
      expect(
        documents(device, 'proxies').filter((path) =>
          /\/[^./]+\.mp4$/.test(path)
        )
      ).toHaveLength(1)
    ).toPass({ timeout: 60_000 })

    await app.restart()
    await expect(screen.getByTestId('timecode')).toBeVisible({
      timeout: 60_000,
    })
    await expect(screen.getByText(UNAVAILABLE)).toBeHidden()
    simctl(device, 'privacy', 'grant', 'photos-add', BUNDLE)
    await app.open()
    await screen.getByTestId('export-start').tap()
    await expect(screen.getByText('Saved to gallery')).toBeVisible({
      timeout: 120_000,
    })

    simctl(device, 'privacy', 'revoke', 'photos', BUNDLE)
    await app.open()
    await expect(screen.getByText(UNAVAILABLE)).toBeVisible({
      timeout: 60_000,
    })
  }
)

test(
  'without access to the photo library the video is copied',
  { platforms: ['ios'] },
  async ({ app, device, screen }) => {
    await pickVideo({ app, device, screen }, 'revoke')
    await expect(async () =>
      expect(projectJson(device)).toContain('/media/')
    ).toPass({ timeout: 30_000 })
    expect(projectJson(device)).not.toContain('ph://')
    expect(documents(device, 'media')).toHaveLength(1)
  }
)
