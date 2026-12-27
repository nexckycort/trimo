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
