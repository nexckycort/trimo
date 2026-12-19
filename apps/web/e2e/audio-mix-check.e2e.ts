import { expect } from 'bun:test'
import { addText } from '@trimo/core'
import { en } from '@trimo/i18n/web'
import {
  choose,
  chooseAdded,
  flow,
  media,
  openEditor,
  project,
  toolsHome,
  until,
} from './support/app'

const copy = { ...en.audioMix, ...en.webAudioMix }
const rate = 48_000

function testTone() {
  const frames = 3 * rate
  const bytes = Buffer.alloc(44 + 2 * frames)
  bytes.write('RIFF', 0)
  bytes.writeUInt32LE(bytes.length - 8, 4)
  bytes.write('WAVEfmt ', 8)
  bytes.writeUInt32LE(16, 16)
  bytes.writeUInt16LE(1, 20)
  bytes.writeUInt16LE(1, 22)
  bytes.writeUInt32LE(rate, 24)
  bytes.writeUInt32LE(rate * 2, 28)
  bytes.writeUInt16LE(2, 32)
  bytes.writeUInt16LE(16, 34)
  bytes.write('data', 36)
  bytes.writeUInt32LE(frames * 2, 40)
  for (let i = 0; i < frames; i++) {
    const at = i / rate
    const amplitude = at > 1.6 && at < 1.85 ? 0.6 : 0.08
    bytes.writeInt16LE(
      Math.round(32_767 * amplitude * Math.sin(2 * Math.PI * 440 * at)),
      44 + i * 2
    )
  }
  return bytes
}

flow(
  'mix check measures a real layered project, seeks to its loudest part and hands off normalization',
  async (page) => {
    await openEditor(page)
    await chooseAdded(
      page,
      () => page.getByRole('button', { name: 'Add media' }).click(),
      `${media}/trimo-e2e-logo.png`
    )
    const tools = page.getByRole('region', { name: 'Tools' })
    await page.evaluate(() => window.trimo.select(null))
    await toolsHome(page)
    await tools.getByRole('button', { name: en.audio.add, exact: true }).click()
    await choose(
      page,
      () => tools.getByRole('button', { name: en.audio.music }).click(),
      {
        name: 'tone.wav',
        mimeType: 'audio/wav',
        buffer: testTone(),
      }
    )
    await until(
      () =>
        page.evaluate(
          () => window.trimo.editorStore.state.history.present.audioClips.length
        ),
      (clips) => clips === 1,
      'tone is on the timeline'
    )
    await page.evaluate(() => window.trimo.select(null))
    await toolsHome(page)
    await tools.getByRole('button', { name: en.audio.add, exact: true }).click()
    await tools.getByRole('button', { name: copy.title, exact: true }).click()
    const inspector = page.getByRole('complementary', {
      name: en.webTools.inspector,
    })
    const analyze = inspector.getByRole('button', {
      name: copy.check,
      exact: true,
    })
    await analyze.click()
    await page
      .getByRole('button', { name: 'Play', exact: true })
      .dispatchEvent('click')
    await inspector
      .getByText(copy.cancelledByPlayback, { exact: true })
      .waitFor()
    await analyze.click()
    await page.getByRole('button', { name: 'Play', exact: true }).waitFor()
    const mix = inspector.getByRole('region', {
      name: copy.current,
      exact: true,
    })
    await mix.waitFor({ state: 'visible' })
    const mixText = await mix.innerText()
    expect(mixText).toMatch(/-\d+\.\d LUFS/)
    expect(mixText).toContain('-4.4 dBTP')

    const titled = addText(await project(page), 'title', 0, 'A title')
    await page.evaluate(
      (texts) => window.trimo.edit((current) => ({ ...current, texts })),
      titled.texts
    )
    expect((await project(page)).texts).toHaveLength(1)
    expect(await mix.innerText()).toBe(mixText)
    expect(await inspector.getByText(copy.stale).count()).toBe(0)

    const highest = inspector.getByRole('button', { name: /LUFS/ }).first()
    await highest.click()
    await until(
      () => page.evaluate(() => window.trimo.playheadUs()),
      (atUs) => atUs >= 1_500_000 && atUs <= 1_600_000,
      'the selected 400 ms window contains the loud tone'
    )
    await inspector
      .getByRole('combobox', { name: copy.target })
      .selectOption('broadcast')
    await inspector.getByRole('heading', { name: copy.estimate }).waitFor()
    await inspector.getByRole('button', { name: copy.apply }).click()
    await inspector.getByText(copy.applied, { exact: true }).waitFor()
    await page
      .getByRole('button', { name: en.export.title, exact: true })
      .click()
    const dialog = page.getByRole('dialog')
    expect(
      await dialog.getByRole('combobox', { name: /^Loudness/ }).inputValue()
    ).toBe('broadcast')
    await page.keyboard.press('Escape')
    await dialog.waitFor({ state: 'hidden' })
    await page.evaluate(() =>
      window.trimo.edit((current) => ({
        ...current,
        audioClips: current.audioClips.map((clip) => ({ ...clip, volume: 0 })),
      }))
    )
    await inspector.getByText(copy.stale, { exact: true }).waitFor()
    await analyze.click()
    await inspector.getByText(copy.silent, { exact: true }).waitFor()
  }
)
