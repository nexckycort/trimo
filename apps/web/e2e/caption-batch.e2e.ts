import { expect } from 'bun:test'
import {
  choose,
  chooseAdded,
  expectProject,
  flow,
  media,
  openEditor,
  until,
} from './support/app'

const SRT = `1
00:00:00,500 --> 00:00:01,500
Mila y Milagros.

2
00:00:02,000 --> 00:00:02,500
Hola  mila.
`

flow(
  'batch cleanup and timing of imported captions can be undone',
  async (page) => {
    await openEditor(page)
    await chooseAdded(
      page,
      () => page.getByRole('button', { name: 'Add media' }).click(),
      `${media}/trimo-e2e-logo.png`
    )
    const tools = page.getByRole('region', { name: 'Tools' })
    const inspector = page.getByRole('complementary', { name: 'Inspector' })
    await tools.getByRole('button', { name: 'Text', exact: true }).click()
    await tools.getByRole('button', { name: 'Captions', exact: true }).click()
    await choose(
      page,
      () =>
        inspector.getByRole('button', { name: 'Import .srt or .vtt' }).click(),
      {
        name: 'batch.srt',
        mimeType: 'application/x-subrip',
        buffer: Buffer.from(SRT),
      }
    )
    await expectProject(
      page,
      (project) => project.texts.length === 2,
      'imported an SRT'
    )
    await inspector
      .getByRole('button', { name: 'Edit captions', exact: true })
      .click()
    await inspector.getByRole('button', { name: 'Find & replace' }).click()
    const find = inspector.getByRole('textbox', { name: 'Find', exact: true })
    const replacement = inspector.getByRole('textbox', { name: 'Replace with' })
    const replace = inspector.getByRole('button', { name: 'Apply replacement' })
    await find.fill('mila')
    await replacement.fill('Mía')
    await inspector
      .getByText('2 captions will change.', { exact: true })
      .waitFor()
    await inspector
      .getByRole('list', { name: 'Preview of the first changes' })
      .getByText('Mía y Milagros.', { exact: true })
      .waitFor()
    await expectProject(
      page,
      (project) => project.texts[0]?.text === 'Mila y Milagros.',
      'preview does not commit text'
    )
    await replace.click()
    await expectProject(
      page,
      (project) =>
        project.texts[0]?.text === 'Mía y Milagros.' &&
        project.texts[1]?.text === 'Hola  Mía.',
      'replaced whole words and left the longer word alone'
    )

    await find.fill('  ')
    await replacement.fill(' ')
    await inspector
      .getByText('1 caption will change.', { exact: true })
      .waitFor()
    await replace.click()
    await expectProject(
      page,
      (project) => project.texts[1]?.text === 'Hola Mía.',
      'replaced a double space with a single space'
    )

    await inspector.getByRole('button', { name: 'Shift timing' }).click()
    const offset = inspector.getByRole('spinbutton', { name: 'Offset (ms)' })
    const shift = inspector.getByRole('button', { name: 'Apply timing shift' })
    await offset.fill('750')
    await inspector.getByText(/Limited to \+500 ms/).waitFor()
    await shift.click()
    await expectProject(
      page,
      (project) =>
        project.texts[0]?.startUs === 1_000_000 &&
        project.texts[0]?.endUs === 2_000_000 &&
        project.texts[1]?.startUs === 2_500_000 &&
        project.texts[1]?.endUs === 3_000_000,
      'shifted both caption boundaries without changing durations'
    )

    await until(
      () =>
        page.evaluate(async () => {
          const current = window.trimo.editorStore.state.history.present
          const saved = await window.trimo.loadProject(current.id)
          return saved._tag === 'Ok'
            ? saved.project.texts.map((cue) => [
                cue.text,
                cue.startUs,
                cue.endUs,
              ])
            : { status: saved._tag }
        }),
      (cues) =>
        JSON.stringify(cues) ===
        JSON.stringify([
          ['Mía y Milagros.', 1_000_000, 2_000_000],
          ['Hola Mía.', 2_500_000, 3_000_000],
        ]),
      'the changes are saved to the project'
    )
    await offset.fill('1')
    await inspector
      .getByText(
        "Captions already reach the end of the video and can't move later."
      )
      .waitFor()
    expect(await shift.isDisabled()).toBe(true)
    await offset.fill('-0.5')
    await shift.click()
    await expectProject(
      page,
      (project) => project.texts[0]?.startUs === 999_500,
      'shifted earlier by half a millisecond'
    )
    const undo = page.getByRole('button', { name: 'Undo', exact: true })
    await undo.click()
    await expectProject(
      page,
      (project) => project.texts[0]?.startUs === 1_000_000,
      'undid the fractional shift'
    )
    await undo.click()
    await expectProject(
      page,
      (project) =>
        project.texts[0]?.startUs === 500_000 &&
        project.texts[1]?.startUs === 2_000_000 &&
        project.texts[0]?.text === 'Mía y Milagros.',
      'undid the clamped shift'
    )
    await undo.click()
    await expectProject(
      page,
      (project) => project.texts[1]?.text === 'Hola  Mía.',
      'undid only the whitespace cleanup'
    )
    await undo.click()
    await expectProject(
      page,
      (project) =>
        project.texts[0]?.text === 'Mila y Milagros.' &&
        project.texts[1]?.text === 'Hola  mila.',
      'restored both original caption texts'
    )
  }
)
