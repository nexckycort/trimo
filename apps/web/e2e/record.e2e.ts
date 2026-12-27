import { expect } from 'bun:test'
import {
  openEditorWith,
  expectProject,
  flow,
  history,
  media,
  movePlayhead,
  openEditor,
  until,
} from './support/app'

flow(
  'the camera records a clip into the project at the playhead',
  async (page) => {
    await openEditorWith(page, `${media}/trimo-e2e-a.mp4`)
    const imported = await expectProject(
      page,
      (p) => p.clips.length === 1,
      'imported a clip'
    )
    const original = imported.clips[0]
    if (!original) throw new Error('Missing the original clip')
    await movePlayhead(page, 0)
    const tools = page.getByRole('region', { name: 'Tools' })
    await tools.getByRole('button', { name: 'Record', exact: true }).click()
    const recorder = page.getByRole('dialog', { name: 'Record' })
    await recorder.locator('video').waitFor()
    await until(
      () =>
        recorder
          .locator('video')
          .evaluate((video: HTMLVideoElement) => video.videoWidth),
      (width) => width > 0,
      'the camera shows its live picture'
    )

    const steps = (await history(page)).steps
    await recorder.getByRole('button', { name: 'Start recording' }).click()
    const timer = recorder.getByRole('timer', { name: 'Recording time' })
    await until(
      () => timer.textContent(),
      (text) => (text ?? '').endsWith('00:01'),
      'the recording is under way'
    )
    await recorder.getByRole('button', { name: 'Pause recording' }).click()
    await recorder.getByRole('button', { name: 'Resume recording' }).click()
    await until(
      () => timer.textContent(),
      (text) => (text ?? '').endsWith('00:02'),
      'the timer counts the recording'
    )
    await recorder.getByRole('button', { name: 'Stop recording' }).click()
    await recorder.waitFor({ state: 'detached', timeout: 15_000 })
    await expectProject(
      page,
      (p) => {
        const first = p.clips[0]
        const asset = first ? p.assets[first.assetId] : undefined
        return (
          p.clips.length === 2 &&
          p.clips[1]?.id === original.id &&
          first?.assetId !== original.assetId &&
          asset?.kind === 'video' &&
          asset.uri.startsWith('media/') &&
          asset.durationUs > 1_500_000
        )
      },
      'the recording lands as a video clip at the playhead'
    )
    expect((await history(page)).steps).toBe(steps + 1)
  }
)

flow('a blocked camera explains how to allow it', async (page) => {
  await openEditor(page)
  await page.evaluate(() => {
    const devices = navigator.mediaDevices
    const original = devices.getUserMedia.bind(devices)
    Reflect.set(window, 'allowCamera', () => {
      devices.getUserMedia = original
    })
    devices.getUserMedia = () =>
      Promise.reject(new DOMException('Blocked', 'NotAllowedError'))
  })
  const tools = page.getByRole('region', { name: 'Tools' })
  await tools.getByRole('button', { name: 'Record', exact: true }).click()
  const recorder = page.getByRole('dialog', { name: 'Record' })
  const notice = recorder.getByRole('alert')
  await notice.getByText('Record with Trimo').waitFor()
  await notice.getByText(/site settings/).waitFor()
  console.log('ok: a denied camera shows the permission notice')

  await page.evaluate(() => Reflect.get(window, 'allowCamera')())
  await notice.getByRole('button', { name: 'Allow access' }).click()
  await recorder.getByRole('button', { name: 'Start recording' }).waitFor()
  await expect(notice.count()).resolves.toBe(0)
  console.log('ok: allowing access opens the camera')

  await page.keyboard.press('Escape')
  await recorder.waitFor({ state: 'detached' })
  await expectProject(page, (p) => p.clips.length === 0, 'closing adds nothing')
})
