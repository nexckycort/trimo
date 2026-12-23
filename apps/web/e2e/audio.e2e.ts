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
  project,
  toolsHome,
  until,
} from './support/app'
import { clicksWav, toneWav } from './support/clicks-wav'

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

flow(
  'a music clip changes speed and keeps it through a split',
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
      { name: 'clicks.wav', mimeType: 'audio/wav', buffer: clicksWav(3, 0.5) }
    )
    await expectProject(page, (p) => p.audioClips.length === 1, 'music added')

    await tools.getByRole('button', { name: 'Speed' }).click()
    await inspector.getByRole('radio', { name: '2×' }).click()
    await expectProject(
      page,
      (p) =>
        p.audioClips[0]?.speed === 2 &&
        audioClipEndUs(p.audioClips[0]) === 1_500_000,
      'the music plays twice as fast in half the time'
    )
    await inspector.getByRole('radio', { name: '0.5×' }).click()
    await expectProject(
      page,
      (p) =>
        p.audioClips[0]?.speed === 0.5 &&
        audioClipEndUs(p.audioClips[0]) === 6_000_000,
      'slowed down it takes twice as long'
    )
    await page.keyboard.press('Escape')
    await page.keyboard.press('Control+z')
    await expectProject(
      page,
      (p) => p.audioClips[0]?.speed === 2,
      'Undo steps back one speed'
    )

    await movePlayhead(page, 1_000_000)
    await tools.getByRole('button', { name: 'Split' }).click()
    await expectProject(
      page,
      (p) => p.audioClips.length === 2,
      'Split cuts the sped clip'
    )
    expect((await project(page)).audioClips).toMatchObject([
      { startUs: 0, inUs: 0, outUs: 2_000_000, speed: 2 },
      { startUs: 1_000_000, inUs: 2_000_000, outUs: 3_000_000, speed: 2 },
    ])
  }
)

await gpuFlow(
  'slowed music exports whole and at its own pitch',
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
      { name: 'tone.wav', mimeType: 'audio/wav', buffer: toneWav(3, 440) }
    )
    await tools.getByRole('button', { name: 'Speed' }).click()
    await page
      .getByRole('complementary', { name: 'Inspector' })
      .getByRole('radio', { name: '0.5×' })
      .click()
    await expectProject(
      page,
      (p) => p.audioClips[0]?.speed === 0.5,
      'the music is slowed down'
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
    const file = Bun.file(await (await download).path())
    const sound = await page.evaluate(
      async (base64) => {
        const context = new OfflineAudioContext(1, 1, 48_000)
        const decoded = await context.decodeAudioData(
          Uint8Array.from(atob(base64), (char) => char.charCodeAt(0)).buffer
        )
        const second = decoded.getChannelData(0).slice(4.5 * 48_000, 264_000)
        return {
          seconds: decoded.duration,
          hertz: second.filter(
            (sample, at) => sample >= 0 && (second[at - 1] ?? 0) < 0
          ).length,
        }
      },
      Buffer.from(await file.arrayBuffer()).toString('base64')
    )
    expect(Math.abs(sound.seconds - 6)).toBeLessThan(0.1)
    expect(Math.abs(sound.hertz - 440)).toBeLessThan(5)
    console.log('ok: the export lasts 6 s and still sounds at 440 Hz')
  },
  { timeoutMs: 120_000 }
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
