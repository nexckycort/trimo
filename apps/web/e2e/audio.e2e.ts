import { expect } from 'bun:test'
import type { Page } from 'playwright'
import { choose, flow, media, openEditor, until } from './support/app'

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

flow(
  'music, fades, beats and voice-over',
  async (page) => {
    await openEditor(page)
    await choose(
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

    await page.keyboard.press('Escape')
    await page.keyboard.press('Escape')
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
