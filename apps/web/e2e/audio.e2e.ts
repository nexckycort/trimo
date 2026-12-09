import { expect } from 'bun:test'
import { audioClipEndUs, projectDurationUs } from '@trimo/core'
import { ALL_FORMATS, BlobSource, Input } from 'mediabunny'
import type { Page } from 'playwright'
import {
  choose,
  chooseAdded,
  expectProject,
  flow,
  gpuFlow,
  media,
  movePlayhead,
  openEditor,
  previewLuma,
  toolsHome,
  until,
} from './support/app'

const clicksWav = (seconds: number, everySeconds: number) => {
  const rate = 48_000
  const frames = rate * seconds
  const bytes = new DataView(new ArrayBuffer(44 + frames * 2))
  const text = (offset: number, value: string) =>
    new TextEncoder()
      .encode(value)
      .forEach((byte, index) => bytes.setUint8(offset + index, byte))
  text(0, 'RIFF')
  bytes.setUint32(4, 36 + frames * 2, true)
  text(8, 'WAVEfmt ')
  bytes.setUint32(16, 16, true)
  bytes.setUint16(20, 1, true)
  bytes.setUint16(22, 1, true)
  bytes.setUint32(24, rate, true)
  bytes.setUint32(28, rate * 2, true)
  bytes.setUint16(32, 2, true)
  bytes.setUint16(34, 16, true)
  text(36, 'data')
  bytes.setUint32(40, frames * 2, true)
  const clickFrames = rate / 50
  Array.from({ length: frames }, (_, frame) => {
    const loud = frame % (rate * everySeconds) < clickFrames
    const sample = loud ? Math.sin(frame / 3) * 0.8 : 0
    bytes.setInt16(44 + frame * 2, Math.round(sample * 32_767), true)
  })
  return Buffer.from(bytes.buffer)
}

const audio = (page: Page) =>
  page.evaluate(() => {
    const state = window.trimo.editorStore.state
    const present = state.history.present
    return {
      steps: state.history.past.length,
      markers: present.markers.length,
      clips: present.audioClips.map((clip) => ({
        id: clip.id,
        kind: present.assets[clip.assetId]?.kind,
        durationUs: clip.outUs - clip.inUs,
        fadeInUs: clip.fadeInUs,
      })),
    }
  })

const expectAudio = (
  page: Page,
  check: (state: Awaited<ReturnType<typeof audio>>) => unknown,
  what: string,
  timeoutMs?: number
) => until(() => audio(page), check, what, timeoutMs)

const AUDIO_MIDDLE_Y = 166
const VIDEO_US = 4_000_000
const MUSIC_TAIL_US = 2_500_000
const SCROLLED_US = 5_000_000

flow(
  'music dragged to the edge runs past the end of the video',
  async (page) => {
    await openEditor(page)
    await chooseAdded(
      page,
      () => page.getByRole('button', { name: 'Add media' }).click(),
      `${media}/trimo-e2e-a.mp4`
    )
    const tools = page.getByRole('region', { name: 'Tools' })
    await tools.getByRole('button', { name: 'Edit' }).waitFor()
    await tools.getByRole('button', { name: 'Audio' }).click()
    await choose(
      page,
      () => tools.getByRole('button', { name: 'Music' }).click(),
      { name: 'clicks.wav', mimeType: 'audio/wav', buffer: clicksWav(3, 0.5) }
    )
    await expectProject(page, (p) => p.audioClips.length === 1, 'music added')
    await until(
      () => page.evaluate(() => window.trimo.initialView()),
      Boolean,
      'the timeline reports its view'
    )
    const view = (await page.evaluate(() => window.trimo.initialView()))!
    const timeline = page.locator('canvas[aria-label="Timeline"]')
    const box = (await timeline.boundingBox())!
    const y = box.y + AUDIO_MIDDLE_Y
    await page.mouse.move(
      box.x + ((500_000 - view.startUs) * view.pxPerSecond) / 1_000_000,
      y
    )
    await page.mouse.down()
    await page.mouse.move(box.x + box.width - 2, y, { steps: 12 })
    await Bun.sleep(1_500)
    await page.mouse.up()
    const widthUs = (box.width * 1_000_000) / view.pxPerSecond
    const unscrolledReachUs =
      Math.max(view.startUs + widthUs, VIDEO_US + widthUs / 2) + MUSIC_TAIL_US
    await expectProject(
      page,
      (p) =>
        p.audioClips.every(
          (clip) => audioClipEndUs(clip) > unscrolledReachUs + SCROLLED_US
        ) && projectDurationUs(p) === VIDEO_US,
      'the music keeps scrolling past the end of the video'
    )
  }
)

flow(
  'music, fades, beats and voice-over',
  async (page) => {
    await openEditor(page)
    await chooseAdded(
      page,
      () => page.getByRole('button', { name: 'Add media' }).click(),
      `${media}/trimo-e2e-a.mp4`
    )
    const tools = page.getByRole('region', { name: 'Tools' })
    const inspector = page.getByRole('complementary', { name: 'Inspector' })
    await tools.getByRole('button', { name: 'Edit' }).waitFor()

    await tools.getByRole('button', { name: 'Audio' }).click()
    await choose(
      page,
      () => tools.getByRole('button', { name: 'Music' }).click(),
      { name: 'clicks.wav', mimeType: 'audio/wav', buffer: clicksWav(4, 0.5) }
    )
    await expectAudio(
      page,
      (state) => state.clips.length === 1 && state.clips[0]?.kind === 'audio',
      'Music adds an audio clip'
    )
    const added = await audio(page)

    await tools.getByRole('button', { name: 'Fade', exact: true }).click()
    await inspector.getByRole('slider', { name: 'Fade in' }).press('End')
    await expectAudio(
      page,
      (state) => (state.clips[0]?.fadeInUs ?? 0) > 0,
      'Fade in on the music clip'
    )
    await page.keyboard.press('Escape')
    await page.keyboard.press('Control+z')
    await expectAudio(
      page,
      (state) => state.clips[0]?.fadeInUs === 0 && state.steps === added.steps,
      'Undo removes the fade'
    )
    await page.keyboard.press('Control+z')
    await expectAudio(
      page,
      (state) => state.clips.length === 0,
      'Undo removes the music'
    )
    await page.keyboard.press('Control+Shift+z')
    await expectAudio(page, (state) => state.clips.length === 1, 'Redo music')

    await toolsHome(page)
    await tools.getByRole('button', { name: 'Audio' }).click()
    await tools.getByRole('button', { name: 'Beats' }).click()
    await inspector.getByRole('button', { name: 'Detect' }).click()
    await expectAudio(
      page,
      (state) => state.markers >= 4,
      'Beat detection marks the clicks'
    )

    await tools.getByRole('button', { name: 'Record voice' }).click()
    const startedAt = Date.now()
    await inspector.getByRole('button', { name: 'Record' }).click()
    const stop = inspector.getByRole('button', { name: 'Stop' })
    await stop.waitFor({ timeout: 15_000 })
    await inspector.getByRole('meter', { name: 'Microphone level' }).evaluate(
      (meter: HTMLMeterElement) =>
        new Promise<void>((resolve) => {
          const check = () =>
            meter.value > 0 ? resolve() : requestAnimationFrame(check)
          check()
        })
    )
    console.log('ok: the level meter follows the microphone')
    await stop.click()
    const elapsedUs = (Date.now() - startedAt) * 1000
    await expectAudio(
      page,
      (state) => state.clips.length === 2,
      'Voice-over records into project media',
      15_000
    )
    const voice = (await audio(page)).clips.find(
      (clip) => clip.id !== added.clips[0]?.id
    )
    expect(voice?.durationUs).toBeGreaterThan(0)
    expect(voice?.durationUs).toBeLessThanOrEqual(elapsedUs)
  },
  { context: { permissions: ['microphone'] } }
)

await gpuFlow(
  'music longer than the video plays over black to its end and exports whole',
  async (page) => {
    await page.addInitScript(() =>
      Reflect.deleteProperty(window, 'showSaveFilePicker')
    )
    await openEditor(page)
    await chooseAdded(
      page,
      () => page.getByRole('button', { name: 'Add media' }).click(),
      `${media}/trimo-e2e-a.mp4`
    )
    const tools = page.getByRole('region', { name: 'Tools' })
    await tools.getByRole('button', { name: 'Edit' }).waitFor()
    await tools.getByRole('button', { name: 'Audio' }).click()
    await choose(
      page,
      () => tools.getByRole('button', { name: 'Music' }).click(),
      { name: 'clicks.wav', mimeType: 'audio/wav', buffer: clicksWav(7, 0.5) }
    )
    await expectProject(
      page,
      (p) => p.audioClips.length === 1 && projectDurationUs(p) === VIDEO_US,
      'the music outlasts the video'
    )
    await page
      .getByLabel('Duration', { exact: true })
      .filter({ hasText: '00:07' })
      .waitFor()
    console.log('ok: the duration counts the music')

    await movePlayhead(page, 2_000_000)
    await until(
      () => previewLuma(page),
      (luma) => luma > 90,
      'the video shows while it lasts'
    )
    await movePlayhead(page, 6_000_000)
    await until(
      () => page.evaluate(() => window.trimo.playheadUs()),
      (us) => us === 6_000_000,
      'the playhead goes past the end of the video'
    )
    await until(
      () => previewLuma(page),
      (luma) => luma < 5,
      'after the video the preview is black'
    )

    await page.getByRole('button', { name: 'Export', exact: true }).click()
    await page
      .getByRole('dialog')
      .getByRole('button', { name: 'Export', exact: true })
      .click()
    const status = page.getByRole('region', { name: 'Export', exact: true })
    await status.locator('progress[value="100"]').waitFor({ timeout: 60_000 })
    const download = page.waitForEvent('download')
    await status.getByRole('button', { name: 'Download', exact: true }).click()
    const input = new Input({
      formats: ALL_FORMATS,
      source: new BlobSource(Bun.file(await (await download).path())),
    })
    expect(Math.abs((await input.computeDuration()) - 7)).toBeLessThan(0.1)
    input.dispose()
    console.log('ok: the export lasts as long as the music')
  },
  { timeoutMs: 120_000 }
)
