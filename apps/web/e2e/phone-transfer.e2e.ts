import { expect, test } from 'bun:test'
import { decodeProject, PROJECT_VERSION } from '@trimo/core'
import type { Page } from 'playwright'
import {
  chooseAdded,
  deleteProjectFromHome,
  expectProject,
  flow,
  media,
  openEditor,
  project,
  until,
} from './support/app'
import { fileTag, privateAddress, startFakePhone } from './support/fake-phone'

const transferFlow = (name: string, run: (page: Page) => Promise<void>) =>
  privateAddress
    ? flow(name, run)
    : test.skip(`${name} (no private IPv4 address for the fake phone)`, () => {})

const LONGER_THAN_ITS_SAMPLES = 'trimo-e2e-gaps.mp4'

const addClip = async (page: Page, file = 'trimo-e2e-a.mp4') => {
  await chooseAdded(
    page,
    () => page.getByRole('button', { name: 'Add media' }).click(),
    `${media}/${file}`
  )
  await expectProject(
    page,
    (current) => current.clips.length === 1,
    'added a video clip'
  )
}

const submitCode = async (page: Page, code: string) => {
  await page.getByRole('textbox', { name: 'Phone code' }).fill(code)
  await page.getByRole('button', { name: 'Connect', exact: true }).click()
}

const openReceive = async (page: Page, code: string) => {
  await page.getByRole('button', { name: 'Receive from phone' }).click()
  await submitCode(page, code)
}

const hashProjectMedia = (page: Page) =>
  page.evaluate(async () => {
    const currentProject = window.trimo.editorStore.state.history.present
    const root = await navigator.storage.getDirectory()
    return Promise.all(
      Object.values(currentProject.assets).map(async (asset) => {
        const parts = asset.uri.split('/')
        const fileName = parts.pop()
        if (!fileName) throw new Error('Media path is empty')
        const parent = await parts.reduce(
          (folder, segment) =>
            folder.then((entry) => entry.getDirectoryHandle(segment)),
          Promise.resolve(root)
        )
        const file = await parent
          .getFileHandle(fileName)
          .then((handle) => handle.getFile())
        const digest = await crypto.subtle.digest(
          'SHA-256',
          await file.arrayBuffer()
        )
        return Array.from(new Uint8Array(digest)).join(',')
      })
    )
  })

const openCardSend = async (page: Page, name: string, code: string) => {
  await page.getByRole('link', { name: 'Back to my videos' }).click()
  await page.getByRole('button', { name: `More options for ${name}` }).click()
  await page.getByRole('menuitem', { name: 'Send to phone' }).click()
  await submitCode(page, code)
}

transferFlow('projects transfer to the phone and back', async (page) => {
  await openEditor(page)
  await addClip(page)
  const original = await project(page)
  const hashes = await hashProjectMedia(page)
  const phone = await startFakePhone({
    origin: new URL(page.url()).origin,
  })
  try {
    await page.getByRole('button', { name: 'Send to phone' }).click()
    await submitCode(page, phone.code)
    await page.getByRole('button', { name: 'Send anyway' }).click()
    await page
      .getByRole('status')
      .getByText(/project is on your phone/i)
      .waitFor()
    await page.getByRole('button', { name: 'Close' }).click()
    expect(phone.commitCalls()).toBe(1)
    const sent = await phone.uploadedFiles()
    expect(sent.map((file) => file.path)).toContain('project.json')
    expect(
      sent.some((file) => file.bytes > 0 && file.path.endsWith('.mp4'))
    ).toBe(true)
    const video = sent.find((file) => file.path.endsWith('.mp4'))
    expect(video).toBeDefined()
    expect(await phone.uploadedBytes(video?.path ?? '')).toEqual(
      Buffer.from(await Bun.file(`${media}/trimo-e2e-a.mp4`).arrayBuffer())
    )

    phone.setOfferFromReceived()
    await deleteProjectFromHome(page, original.name)
    await openReceive(page, phone.code)
    await page.waitForURL(/\/editor\//)
    expect(await project(page)).toMatchObject({
      name: original.name,
      clips: original.clips,
    })
    expect(await hashProjectMedia(page)).toEqual(hashes)
  } finally {
    await phone.stop()
  }
})

transferFlow(
  'project transfer resumes after dropped connections',
  async (page) => {
    await openEditor(page)
    await addClip(page)
    const hashes = await hashProjectMedia(page)
    const sourceBytes = Buffer.from(
      await Bun.file(`${media}/trimo-e2e-a.mp4`).arrayBuffer()
    )
    const name = (await project(page)).name
    const phone = await startFakePhone({
      origin: new URL(page.url()).origin,
      dropUploadOnceAfterBytes: 20_000,
      dropDownloadOnceAfterBytes: 20_000,
    })
    try {
      await page.getByRole('button', { name: 'Send to phone' }).click()
      await submitCode(page, phone.code)
      await page.getByRole('button', { name: 'Send anyway' }).click()
      await page
        .getByRole('status')
        .getByText(/project is on your phone/i)
        .waitFor()
      await page.getByRole('button', { name: 'Close' }).click()
      expect(phone.uploadOffsets.some((offset) => offset > 0)).toBe(true)
      const sentVideo = (await phone.uploadedFiles()).find((file) =>
        file.path.endsWith('.mp4')
      )
      expect(await phone.uploadedBytes(sentVideo?.path ?? '')).toEqual(
        sourceBytes
      )

      phone.setOfferFromReceived()
      await deleteProjectFromHome(page, name)
      await openReceive(page, phone.code)
      await page.waitForURL(/\/editor\//)
      expect(phone.downloadRanges).toContain(20_000)
      expect(await hashProjectMedia(page)).toEqual(hashes)
    } finally {
      await phone.stop()
    }
  }
)

const writeStored = (page: Page, path: string, bytes: Uint8Array) =>
  page.evaluate(
    async (file) => {
      const parts = file.path.split('/')
      const name = parts.pop() ?? ''
      const parent = await parts.reduce(
        (folder, segment) =>
          folder.then((entry) =>
            entry.getDirectoryHandle(segment, { create: true })
          ),
        navigator.storage.getDirectory()
      )
      const handle = await parent.getFileHandle(name, { create: true })
      const writable = await handle.createWritable()
      await writable.write(new Uint8Array(file.bytes))
      await writable.close()
    },
    { path, bytes: [...bytes] }
  )

const storedMedia = (page: Page) =>
  page.evaluate(async () => {
    const root = await navigator.storage.getDirectory()
    const folder = await root.getDirectoryHandle('media')
    const files: Record<string, number> = {}
    for await (const handle of folder.values())
      if (handle.kind === 'file')
        files[`media/${handle.name}`] = (await handle.getFile()).size
    return files
  })

const fixtureBytes = async () =>
  new Uint8Array(
    await Bun.file(`${media}/${LONGER_THAN_ITS_SAMPLES}`).arrayBuffer()
  )

const assetUri = async (page: Page) =>
  Object.values((await project(page)).assets)[0]?.uri ?? ''

const sendOpenProject = async (page: Page, code: string) => {
  await page.getByRole('button', { name: 'Send to phone' }).click()
  await submitCode(page, code)
  await page.getByRole('button', { name: 'Send anyway' }).click()
  await page
    .getByRole('status')
    .getByText(/project is on your phone/i)
    .waitFor()
  await page.getByRole('button', { name: 'Close' }).click()
}

const receiveAgain = async (
  page: Page,
  code: string,
  prepare = async () => {}
) => {
  const previous = (await project(page)).id
  await page.getByRole('link', { name: 'Back to my videos' }).click()
  await page.getByRole('button', { name: 'Receive from phone' }).waitFor()
  await page.reload()
  await prepare()
  await openReceive(page, code)
  await page.waitForURL(
    (url) =>
      url.pathname.startsWith('/editor/') && !url.pathname.endsWith(previous)
  )
  await expectProject(
    page,
    (current) => current.id !== previous && current.clips.length === 1,
    'opened the received project'
  )
}

const receiveTwice = (outdated: boolean) => async (page: Page) => {
  await openEditor(page)
  await addClip(page, LONGER_THAN_ITS_SAMPLES)
  const hashes = await hashProjectMedia(page)
  const uri = await assetUri(page)
  const source = await fixtureBytes()
  const phone = await startFakePhone({
    origin: new URL(page.url()).origin,
    outdated,
  })
  try {
    await sendOpenProject(page, phone.code)
    phone.setOfferFromReceived()

    await receiveAgain(page, phone.code)
    expect(phone.downloads).toEqual(['project.json'])
    expect(phone.contentChecks).toEqual(outdated ? [uri, uri, uri] : [])
    expect(phone.tagRequests).toEqual(outdated ? [] : [[uri]])
    expect(phone.infoCalls()).toBe(outdated ? 3 : 2)
    expect(await assetUri(page)).toBe(uri)
    expect(await hashProjectMedia(page)).toEqual(hashes)

    phone.downloads.length = 0
    const other = source.map((byte, index) =>
      index === source.length >> 1 ? byte ^ 1 : byte
    )
    await receiveAgain(page, phone.code, () => writeStored(page, uri, other))
    expect(phone.downloads).toEqual(['project.json', uri])
    expect(await assetUri(page)).not.toBe(uri)
    expect(await hashProjectMedia(page)).toEqual(hashes)
    expect((await storedMedia(page))[uri]).toBe(source.length)
    expect(Object.keys(await storedMedia(page))).toHaveLength(2)

    phone.downloads.length = 0
    await receiveAgain(page, phone.code)
    expect(phone.downloads).toEqual(['project.json'])
    expect(await hashProjectMedia(page)).toEqual(hashes)
  } finally {
    await phone.stop()
  }
}

transferFlow(
  'receiving a project again downloads only the media that is not here',
  receiveTwice(false)
)

transferFlow(
  'a phone that cannot describe its media is asked for samples of it',
  receiveTwice(true)
)

const receiveWithStaged = async (
  page: Page,
  staged: (file: string, source: Uint8Array) => [string, Uint8Array]
) => {
  await openEditor(page)
  await addClip(page, LONGER_THAN_ITS_SAMPLES)
  const original = await project(page)
  const hashes = await hashProjectMedia(page)
  const uri = await assetUri(page)
  const source = await fixtureBytes()
  const phone = await startFakePhone({ origin: new URL(page.url()).origin })
  try {
    await sendOpenProject(page, phone.code)
    phone.setOfferFromReceived()
    const projectBytes =
      (await phone.uploadedFiles()).find((file) => file.path === 'project.json')
        ?.bytes ?? 0
    await deleteProjectFromHome(page, original.name)
    const [path, bytes] = staged(
      `${source.length}-${uri.replace('/', '-')}`,
      source
    )
    await writeStored(page, `transfers/${path}`, bytes)
    await writeStored(
      page,
      `transfers/${projectBytes}-project.json`,
      new Uint8Array(projectBytes)
    )
    await writeStored(page, 'transfers/42-old/media/a.mp4', source)

    await openReceive(page, phone.code)
    await page.waitForURL(/\/editor\//)
    expect(await hashProjectMedia(page)).toEqual(hashes)
    await page.waitForFunction(() => {
      const current = window.trimo.editorStore.state.history.present
      return (
        current.clips.length &&
        current.clips.every(
          (clip) => window.trimo.mediaStore.state.originals[clip.assetId]
        )
      )
    })
    const previewHashes = await page.evaluate(() =>
      Promise.all(
        Object.values(
          window.trimo.editorStore.state.history.present.assets
        ).map(async (asset) => {
          const file = window.trimo.mediaStore.state.originals[asset.id]
          if (!file) throw new Error('Missing preview source')
          const digest = await crypto.subtle.digest(
            'SHA-256',
            await file.arrayBuffer()
          )
          return Array.from(new Uint8Array(digest)).join(',')
        })
      )
    )
    expect(previewHashes).toEqual(hashes)
    const folders = await page.evaluate(async () => {
      const names: string[] = []
      for await (const entry of (await navigator.storage.getDirectory()).keys())
        names.push(entry)
      return names
    })
    expect(folders).not.toContain('transfers')
    return { uri, downloads: phone.downloads, ranges: phone.downloadRanges }
  } finally {
    await phone.stop()
  }
}

transferFlow(
  'a reopened transfer keeps finished media and replaces the project file',
  async (page) => {
    const received = await receiveWithStaged(page, (file, source) => [
      file,
      source,
    ])
    expect(received.downloads).toEqual(['project.json'])
  }
)

transferFlow(
  'a finished file with other content is downloaded again',
  async (page) => {
    const received = await receiveWithStaged(page, (file, source) => [
      file,
      new Uint8Array(source.length),
    ])
    expect(received.downloads).toEqual(['project.json', received.uri])
  }
)

transferFlow('files of an abandoned transfer are swept', async (page) => {
  await page.goto('/')
  await writeStored(page, 'transfers/20-media-a.mp4', new Uint8Array(20))
  const staged = () =>
    page.evaluate(async () => {
      const root = await navigator.storage.getDirectory()
      const folder = await root.getDirectoryHandle('transfers')
      const names: string[] = []
      for await (const name of folder.keys()) names.push(name)
      return names
    })
  await page.reload()
  await page.getByRole('button', { name: 'Receive from phone' }).waitFor()
  expect(await staged()).toEqual(['20-media-a.mp4'])
  await page.clock.setSystemTime(Date.now() + 25 * 60 * 60 * 1000)
  await page.reload()
  await until(
    staged,
    (names) => names.length === 0,
    'swept the abandoned transfer'
  )
})

transferFlow(
  'a partial file from another offer is never completed with new bytes',
  async (page) => {
    const received = await receiveWithStaged(page, (file) => [
      `1-${file}`,
      new Uint8Array(20_000),
    ])
    expect(received.downloads).toEqual(['project.json', received.uri])
    expect(received.ranges).toEqual([0, 0])
  }
)

transferFlow(
  'media deleted while its project is being received is downloaded',
  async (page) => {
    await openEditor(page)
    await addClip(page, LONGER_THAN_ITS_SAMPLES)
    const hashes = await hashProjectMedia(page)
    const uri = await assetUri(page)
    const phone = await startFakePhone({
      origin: new URL(page.url()).origin,
      beforeDownload: async (path) => {
        if (path !== 'project.json') return
        await page.evaluate(async (name) => {
          const root = await navigator.storage.getDirectory()
          await (await root.getDirectoryHandle('media')).removeEntry(name)
        }, uri.slice('media/'.length))
      },
    })
    try {
      await sendOpenProject(page, phone.code)
      phone.setOfferFromReceived()
      await receiveAgain(page, phone.code)
      expect(phone.downloads).toEqual(['project.json', uri])
      expect(await hashProjectMedia(page)).toEqual(hashes)
    } finally {
      await phone.stop()
    }
  }
)

transferFlow(
  'media the phone already has is uploaded only when it disappears',
  async (page) => {
    await openEditor(page)
    await addClip(page, LONGER_THAN_ITS_SAMPLES)
    const uri = await assetUri(page)
    const source = await fixtureBytes()
    const tag = await fileTag(source)
    const origin = new URL(page.url()).origin
    const keeps = await startFakePhone({
      origin,
      library: new Map([[uri, tag]]),
    })
    try {
      await sendOpenProject(page, keeps.code)
      expect(new Set(keeps.uploads)).toEqual(new Set(['project.json']))
      expect(keeps.commitCalls()).toBe(1)
    } finally {
      await keeps.stop()
    }
    const loses = await startFakePhone({
      origin,
      library: new Map([[uri, tag]]),
      loseLibraryOnCommit: true,
    })
    try {
      await sendOpenProject(page, loses.code)
      expect(new Set(loses.uploads)).toEqual(new Set(['project.json', uri]))
      expect(loses.commitCalls()).toBe(2)
    } finally {
      await loses.stop()
    }
  }
)

transferFlow('an edit made just before sending is sent', async (page) => {
  await openEditor(page)
  await addClip(page)
  const phone = await startFakePhone({ origin: new URL(page.url()).origin })
  try {
    await page.getByRole('button', { name: 'Send to phone' }).click()
    await page.getByRole('textbox', { name: 'Phone code' }).fill(phone.code)
    await page.evaluate(() =>
      window.trimo.edit((current) => ({ ...current, name: 'Last edit' }))
    )
    await page.getByRole('button', { name: 'Connect', exact: true }).click()
    await page.getByRole('button', { name: 'Send anyway' }).click()
    await page
      .getByRole('status')
      .getByText(/project is on your phone/i)
      .waitFor()
    const sent = decodeProject(
      String(await phone.uploadedBytes('project.json'))
    )
    expect(sent).toMatchObject({
      _tag: 'Ok',
      project: { name: 'Last edit', clips: (await project(page)).clips },
    })
  } finally {
    await phone.stop()
  }
})

transferFlow('incorrect phone codes show the lockout message', async (page) => {
  await page.goto('/')
  const phone = await startFakePhone({ origin: new URL(page.url()).origin })
  try {
    await page.getByRole('button', { name: 'Receive from phone' }).click()
    for (let attempt = 0; attempt < 4; attempt++) {
      await page
        .getByRole('textbox', { name: 'Phone code' })
        .fill(phone.wrongCode)
      await page.getByRole('button', { name: 'Connect', exact: true }).click()
      await page
        .getByRole('alert')
        .getByText(/code is not correct/i)
        .waitFor()
    }
    await page
      .getByRole('textbox', { name: 'Phone code' })
      .fill(phone.wrongCode)
    await page.getByRole('button', { name: 'Connect', exact: true }).click()
    await page
      .getByRole('alert')
      .getByText(/too many incorrect attempts/i)
      .waitFor()
  } finally {
    await phone.stop()
  }
})

transferFlow(
  'phone without AVC shows a warning and can still receive the project',
  async (page) => {
    await openEditor(page)
    await addClip(page)
    const name = (await project(page)).name
    const phone = await startFakePhone({ origin: new URL(page.url()).origin })
    try {
      await openCardSend(page, name, phone.code)
      const warning = page.getByRole('alert')
      await warning.getByText(/1 clip uses avc/i).waitFor()
      expect(await warning.textContent()).not.toContain('media/')
      await page.getByRole('button', { name: 'Send anyway' }).click()
      await page
        .getByRole('status')
        .getByText(/project is on your phone/i)
        .waitFor()
      expect(phone.commitCalls()).toBe(1)
      expect((await phone.uploadedFiles()).length).toBeGreaterThan(0)
    } finally {
      await phone.stop()
    }
  }
)

transferFlow(
  'older phone version stops before uploading a project',
  async (page) => {
    await openEditor(page)
    await addClip(page)
    const name = (await project(page)).name
    const phone = await startFakePhone({
      origin: new URL(page.url()).origin,
      projectVersion: PROJECT_VERSION - 1,
    })
    try {
      await openCardSend(page, name, phone.code)
      await page
        .getByRole('alert')
        .getByText(/update trimo on the phone/i)
        .waitFor()
      expect(await phone.uploadedFiles()).toEqual([])
      expect(phone.commitCalls()).toBe(0)
    } finally {
      await phone.stop()
    }
  }
)
