import { expect } from 'bun:test'
import type { Page } from 'playwright'
import { expectProject, flow, openEditor, until } from './support/app'

const openRecorder = async (page: Page) => {
  const tools = page.getByRole('region', { name: 'Tools' })
  await tools.getByRole('button', { name: 'Record', exact: true }).click()
  const recorder = page.getByRole('dialog', { name: 'Record' })
  await recorder.getByRole('button', { name: 'Start recording' }).waitFor()
  return recorder
}

const script = Array.from(
  { length: 40 },
  (_, line) => `Line ${line + 1} of the script`
).join('\n')

flow(
  'the recorder counts down, shows a grid and a teleprompter',
  async (page) => {
    await openEditor(page)
    const recorder = await openRecorder(page)

    const grid = recorder.getByTestId('framing-grid')
    await recorder.getByRole('button', { name: 'Show the grid' }).click()
    await grid.waitFor()
    await recorder.getByRole('button', { name: 'Hide the grid' }).click()
    await grid.waitFor({ state: 'detached' })
    await recorder.getByRole('button', { name: 'Show the grid' }).click()
    await grid.waitFor()
    console.log('ok: the framing grid toggles')

    await recorder.getByRole('button', { name: 'Timer off' }).click()
    await recorder.getByRole('button', { name: '3 second timer' }).waitFor()
    await recorder.getByRole('button', { name: 'Start recording' }).click()
    const countdown = recorder.getByRole('status', { name: 'Countdown' })
    await countdown.waitFor()
    await until(
      () => countdown.textContent(),
      (text) => text === '2',
      'the countdown counts down'
    )
    await page.keyboard.press('Escape')
    await countdown.waitFor({ state: 'detached' })
    await recorder.getByRole('button', { name: 'Start recording' }).waitFor()
    expect(await recorder.getByRole('timer').count()).toBe(0)
    console.log('ok: Escape cancels the countdown without closing the recorder')

    await recorder
      .getByRole('button', { name: 'Show the teleprompter' })
      .click()
    const editor = recorder.getByRole('region', { name: 'Teleprompter' })
    await editor.getByLabel('Script').fill(script)
    const speed = editor.getByRole('slider', { name: 'Speed' })
    await speed.focus()
    for (let step = 0; step < 5; step++) await page.keyboard.press('ArrowRight')
    await until(
      () => speed.getAttribute('aria-valuetext'),
      (text) => text === '1.5×',
      'the speed slider moves with the keyboard'
    )
    await editor.getByRole('switch', { name: 'Mirror the text' }).check()
    console.log('ok: the teleprompter has a script, speed and mirror')

    await page.reload()
    await page.waitForFunction(() => 'trimo' in window)
    const again = await openRecorder(page)
    await again.getByTestId('framing-grid').waitFor()
    await again.getByRole('button', { name: 'Hide the grid' }).waitFor()
    await again.getByRole('button', { name: '3 second timer' }).waitFor()
    await again.getByRole('button', { name: 'Resolution 1080p' }).waitFor()
    const saved = again.getByRole('region', { name: 'Teleprompter' })
    expect(await saved.getByLabel('Script').inputValue()).toBe(script)
    expect(
      await saved
        .getByRole('slider', { name: 'Speed' })
        .getAttribute('aria-valuetext')
    ).toBe('1.5×')
    expect(
      await saved.getByRole('switch', { name: 'Mirror the text' }).isChecked()
    ).toBe(true)
    console.log('ok: the settings survive a reload')

    await again.getByRole('button', { name: 'Start recording' }).click()
    const timer = again.getByRole('timer', { name: 'Recording time' })
    await timer.waitFor({ timeout: 10_000 })
    const prompter = again.getByRole('button', {
      name: 'Teleprompter',
      exact: true,
    })
    await until(
      () =>
        prompter.locator('span span').evaluate((node) => node.style.transform),
      (transform) => /translateY\(-[1-9]/.test(transform),
      'the teleprompter scrolls while recording'
    )
    const transform = () =>
      prompter.locator('span span').evaluate((node) => node.style.transform)
    await prompter.click()
    const settled = await timer.textContent()
    await until(
      () => timer.textContent(),
      (text) => text !== settled,
      'the timer ticks after the click'
    )
    const ticked = await timer.textContent()
    const held = await transform()
    await until(
      () => timer.textContent(),
      (text) => text !== ticked,
      'the timer keeps counting'
    )
    expect(await transform()).toBe(held)
    console.log('ok: the teleprompter scrolls and a click holds it')

    await again.getByRole('button', { name: 'Stop recording' }).click()
    await again.waitFor({ state: 'detached', timeout: 15_000 })
    await expectProject(
      page,
      (p) => p.clips.length === 1,
      'the take lands as a clip'
    )
  }
)

flow('the quality choice reopens the camera at that size', async (page) => {
  await openEditor(page)
  const recorder = await openRecorder(page)
  const video = recorder.locator('video')
  const height = () =>
    video.evaluate((node: HTMLVideoElement) => node.videoHeight)
  await until(height, (value) => value > 0, 'the camera shows its picture')
  await recorder.getByRole('button', { name: 'Resolution 1080p' }).click()
  await recorder.getByRole('button', { name: 'Resolution 720p' }).waitFor()
  await until(height, (value) => value === 720, 'the camera reopens at 720p')
  await page.reload()
  await page.waitForFunction(() => 'trimo' in window)
  const again = await openRecorder(page)
  await again.getByRole('button', { name: 'Resolution 720p' }).waitFor()
})
