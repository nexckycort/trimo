import {
  chooseAdded,
  expectProject,
  flow,
  media,
  openEditor,
  project,
  until,
} from './support/app'

flow(
  'the preview says which clip lost its file and selects it',
  async (page) => {
    await openEditor(page)
    await chooseAdded(
      page,
      () => page.getByRole('button', { name: 'Add media' }).click(),
      [`${media}/trimo-e2e-a.mp4`, `${media}/trimo-e2e-b.mp4`]
    )
    await expectProject(page, (p) => p.clips.length === 2, 'imported two clips')
    const present = await project(page)
    const second = present.clips[1]
    const uri = second && present.assets[second.assetId]?.uri
    if (!second || !uri) throw new Error('there is no second clip')
    await until(
      () =>
        page.evaluate(async () => {
          const saved = await window.trimo.loadProject(
            window.trimo.editorStore.state.history.present.id
          )
          return saved._tag === 'Ok' && saved.project.clips.length === 2
        }),
      Boolean,
      'the project is saved'
    )
    await page.evaluate(async (path) => {
      const slash = path.lastIndexOf('/')
      let folder = await navigator.storage.getDirectory()
      for (const name of path.slice(0, Math.max(slash, 0)).split('/'))
        if (name) folder = await folder.getDirectoryHandle(name)
      await folder.removeEntry(path.slice(slash + 1))
    }, uri)

    await page.reload()
    const notice = page.getByRole('button', {
      name: /Missing: clip 2\. Click to select it\./,
    })
    await notice.waitFor()
    await notice.click()
    await until(
      () => page.evaluate(() => window.trimo.editorStore.state.selection),
      (selection) => selection?.scope === 'clip' && selection.id === second.id,
      'clicking the notice selects the clip'
    )
  }
)
