import { expect } from 'bun:test'
import { chooseAdded, flow, media, openEditor, until } from './support/app'

const script = Array.from(
  { length: 30 },
  (_, line) => `Line ${line + 1} of the voice-over`
).join('\n')

flow(
  'the teleprompter scrolls over the moving video while a voice-over records',
  async (page) => {
    await openEditor(page)
    await chooseAdded(
      page,
      () => page.getByRole('button', { name: 'Add media' }).click(),
      `${media}/trimo-e2e-a.mp4`
    )
    const tools = page.getByRole('region', { name: 'Tools' })
    const inspector = page.getByRole('complementary', { name: 'Inspector' })
    await tools.getByRole('button', { name: 'Audio' }).click()
    await tools.getByRole('button', { name: 'Record voice' }).click()
    await inspector
      .getByRole('button', { name: 'Show the teleprompter' })
      .click()
    await inspector.getByLabel('Script').fill(script)
    const prompter = page
      .getByRole('region', { name: 'Preview' })
      .getByRole('button', { name: 'Teleprompter', exact: true })
    await prompter.waitFor()
    const transform = () =>
      prompter.locator('span span').evaluate((node) => node.style.transform)
    expect(await transform()).toBe('')
    console.log('ok: the script waits over the preview')

    await inspector.getByRole('button', { name: 'Record' }).click()
    const stop = inspector.getByRole('button', { name: 'Stop' })
    await stop.waitFor({ timeout: 15_000 })
    await until(
      transform,
      (value) => /translateY\(-[1-9]/.test(value),
      'the script scrolls while recording'
    )
    await until(
      () => page.evaluate(() => window.trimo.playheadUs()),
      (us) => us > 0,
      'the video plays while recording'
    )
    await prompter.click()
    const held = await transform()
    await until(
      () => page.evaluate(() => window.trimo.playheadUs()),
      (us) => us > 1_500_000,
      'the video keeps playing with the script held'
    )
    expect(await transform()).toBe(held)
    await stop.click()
    await inspector.waitFor()
    await until(
      () =>
        page.evaluate(
          () => window.trimo.editorStore.state.history.present.audioClips.length
        ),
      (count) => count === 1,
      'the voice-over is added',
      15_000
    )
    expect(await prompter.count()).toBe(0)
  },
  { context: { permissions: ['microphone'] } }
)
