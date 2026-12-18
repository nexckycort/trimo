import { expect } from 'bun:test'
import { projectDurationUs } from '@trimo/core'
import { en } from '@trimo/i18n/web'
import type { Page } from 'playwright'
import {
  choose,
  chooseAdded,
  expectProject,
  flow,
  history,
  movePlayhead,
  openEditor,
  project,
  toolsHome,
} from './support/app'
import { clicksWav } from './support/clicks-wav'

const labels = en.webTranscript

const openSpeech = async (page: Page) => {
  await page.route(/\/assets\/whisper\.worker-[\w-]+\.js$/, (route) =>
    route.fulfill({
      contentType: 'text/javascript',
      headers: { 'Cross-Origin-Embedder-Policy': 'require-corp' },
      body: `
        self.onmessage = ({ data }) => {
          if (data.type === "check") postMessage({ type: "checked", cached: true })
          if (data.type === "transcribe" && data.exactWordEnds) {
            const words = [
              { text: "Hi", startUs: 200000, endUs: 480000 },
              { text: "so", startUs: 500000, endUs: 500000 },
              { text: "um", startUs: 550000, endUs: 850000 },
              { text: "there", startUs: 1700000, endUs: 2300000 },
              { text: "uh", startUs: 3000000, endUs: 3400000 },
              { text: "friend", startUs: 4000000, endUs: 4800000 }
            ]
            postMessage({
              type: "transcribed",
              segments: [{ text: "Hi so um there uh friend", startUs: 200000, endUs: 4800000, words }]
            })
          }
        }
      `,
    })
  )
  await openEditor(page)
  await chooseAdded(
    page,
    () => page.getByRole('button', { name: 'Add media' }).click(),
    import.meta.dir + '/fixtures/transcript-video.webm'
  )
  await expectProject(
    page,
    (p) => p.clips.length === 1,
    'speech is on the timeline'
  )
}

const transcribe = async (page: Page) => {
  await toolsHome(page)
  const tools = page.getByRole('region', { name: 'Tools' })
  await tools.getByRole('button', { name: 'Edit', exact: true }).click()
  await tools.getByRole('button', { name: 'Transcript', exact: true }).click()
  const inspector = page.getByRole('complementary', { name: 'Inspector' })
  await inspector
    .getByRole('combobox', { name: 'Language' })
    .selectOption('auto')
  await inspector.getByRole('button', { name: 'Transcribe clip' }).click()
  return inspector
}

flow(
  'transcript suggestions cut the media only after review and undo together',
  async (page) => {
    await openSpeech(page)
    const inspector = await transcribe(page)
    await inspector
      .getByRole('button', { name: 'Select filler suggestions (2)' })
      .click()
    const review = inspector.getByRole('button', { name: 'Review cut' })
    await review.click()
    const dialog = page.getByRole('alertdialog', {
      name: 'Cut these words from your video?',
    })
    const before = await project(page)
    const snapshot = await history(page)
    expect(before.clips.length).toBe(1)
    expect(await dialog.innerText()).toContain('0.70 s')
    await dialog.getByRole('button', { name: 'Cancel' }).click()
    expect((await history(page)).steps).toBe(snapshot.steps)
    await review.click()
    await dialog
      .getByRole('button', { name: 'Cut selected audio and video' })
      .click()
    await expectProject(
      page,
      (p) =>
        p.clips.length === 3 &&
        projectDurationUs(p) === projectDurationUs(before) - 700_000,
      'the words are removed in one magnetic cut'
    )
    expect((await history(page)).steps).toBe(snapshot.steps + 1)
    await page.keyboard.press('Control+z')
    await expectProject(
      page,
      (p) =>
        p.clips.length === 1 &&
        projectDurationUs(p) === projectDurationUs(before),
      'undo restores the original clip'
    )
  }
)

flow(
  'transcript protects an untimed word between selected neighbours',
  async (page) => {
    await openSpeech(page)
    const inspector = await transcribe(page)
    const untimed = inspector.getByRole('button', { name: 'so, 0.50 s' })
    expect(await untimed.isDisabled()).toBe(true)
    expect(await untimed.getAttribute('title')).toBe(labels.untimed)
    await inspector.getByRole('button', { name: 'Hi, 0.20 s' }).click()
    await inspector
      .getByRole('button', { name: 'um, 0.55 s' })
      .click({ modifiers: ['Shift'] })
    expect(await untimed.getAttribute('aria-pressed')).toBe('false')
    await inspector.getByText(labels.tiny).waitFor()
    expect(
      await inspector.getByRole('button', { name: labels.review }).isDisabled()
    ).toBe(true)
    expect((await project(page)).clips).toHaveLength(1)
  }
)

flow(
  'transcript shortens a spanning caption and blocks audio starting inside a cut',
  async (page) => {
    await openSpeech(page)
    await page.evaluate(() => window.trimo.select(null))
    await toolsHome(page)
    const tools = page.getByRole('region', { name: 'Tools' })
    await tools.getByRole('button', { name: 'Text', exact: true }).click()
    await tools.getByRole('button', { name: 'Captions' }).click()
    await choose(
      page,
      () => page.getByRole('button', { name: 'Import .srt or .vtt' }).click(),
      {
        name: 'speech.srt',
        mimeType: 'application/x-subrip',
        buffer: Buffer.from(
          '1\n00:00:00,200 --> 00:00:02,300\nHi so um there\n'
        ),
      }
    )
    await expectProject(
      page,
      (p) => p.texts[0]?.endUs === 2_300_000,
      'caption spans the filler'
    )
    const inspector = await transcribe(page)
    const filler = inspector.getByRole('button', { name: 'um, 0.55 s' })
    await filler.click()
    const review = inspector.getByRole('button', { name: labels.review })
    await review.click()
    await page
      .getByRole('alertdialog')
      .getByRole('button', { name: labels.remove })
      .click()
    await expectProject(
      page,
      (p) =>
        p.clips.length === 2 &&
        p.texts[0]?.text === 'Hi so um there' &&
        p.texts[0].endUs === 2_000_000,
      'the caption remains and shortens by the cut duration'
    )
    await page.keyboard.press('Control+z')
    await expectProject(
      page,
      (p) => p.clips.length === 1,
      'undo restores the filler'
    )
    await page.evaluate(() => window.trimo.select(null))
    await toolsHome(page)
    await movePlayhead(page, 650_000)
    await tools.getByRole('button', { name: 'Audio' }).click()
    await choose(
      page,
      () => tools.getByRole('button', { name: 'Music' }).click(),
      {
        name: 'clicks.wav',
        mimeType: 'audio/wav',
        buffer: clicksWav(1, 0.5),
      }
    )
    await expectProject(
      page,
      (p) => p.audioClips[0]?.startUs === 650_000,
      'audio starts during the filler'
    )
    await transcribe(page)
    await filler.click()
    await inspector.getByText(labels.layers).waitFor()
    expect(await review.isDisabled()).toBe(true)
  }
)
