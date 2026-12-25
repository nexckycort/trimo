import { expect } from 'bun:test'
import {
  chooseAdded,
  expectProject,
  flow,
  media,
  movePlayhead,
  openEditor,
  toolsHome,
} from './support/app'

flow(
  'undo buttons, text duplicate, brand colors and caption languages',
  async (page) => {
    await openEditor(page)
    await chooseAdded(
      page,
      () => page.getByRole('button', { name: 'Add media' }).click(),
      `${media}/trimo-e2e-a.mp4`
    )
    await expectProject(page, (p) => p.clips.length === 1, 'imported a clip')
    const tools = page.getByRole('region', { name: 'Tools' })
    const inspector = page.getByRole('complementary', { name: 'Inspector' })
    const undo = page.getByRole('button', { name: 'Undo', exact: true })
    const redo = page.getByRole('button', { name: 'Redo', exact: true })

    await tools.getByRole('button', { name: 'Edit', exact: true }).click()
    await movePlayhead(page, 1_000_000)
    await page.keyboard.press('s')
    await expectProject(page, (p) => p.clips.length === 2, 'split')
    await undo.click()
    await expectProject(page, (p) => p.clips.length === 1, 'the Undo button')
    await redo.click()
    await expectProject(page, (p) => p.clips.length === 2, 'the Redo button')
    expect(await redo.isDisabled()).toBe(true)

    await toolsHome(page)
    await tools.getByRole('button', { name: 'Text', exact: true }).click()
    await tools.getByRole('button', { name: 'Add text' }).click()
    await expectProject(page, (p) => p.texts.length === 1, 'Add text')
    await inspector.getByRole('textbox', { name: 'Text' }).press('Escape')
    await page.keyboard.press('d')
    await expectProject(
      page,
      (p) => p.texts.length === 2,
      'Duplicate copies the text'
    )
    const selected = await page.evaluate(
      () => window.trimo.editorStore.state.selection?.id
    )
    expect(selected).toBe(
      await page.evaluate(
        () => window.trimo.editorStore.state.history.present.texts[1]?.id
      )
    )

    await tools.getByRole('button', { name: 'Style', exact: true }).click()
    const custom = inspector.getByLabel('Color: Custom color', { exact: true })
    const hex = `#${(0x12_34_56).toString(16)}`
    await custom.fill(hex)
    await custom.dispatchEvent('change')
    await inspector
      .getByRole('radio', { name: `Recent color ${hex.toUpperCase()}` })
      .first()
      .waitFor()
    await inspector
      .getByRole('button', { name: 'Save this color to your brand kit' })
      .first()
      .click()
    await inspector
      .getByRole('radio', { name: `Brand color ${hex.toUpperCase()}` })
      .first()
      .waitFor()
    console.log('ok: custom colors become recent and can join the brand kit')

    await toolsHome(page)
    await tools.getByRole('button', { name: 'Text', exact: true }).click()
    await tools.getByRole('button', { name: 'Captions' }).click()
    const languages = inspector.getByRole('combobox', { name: 'Language' })
    expect(await languages.locator('option').count()).toBe(8)
    console.log('ok: captions offer every Whisper language Trimo names')
  }
)
