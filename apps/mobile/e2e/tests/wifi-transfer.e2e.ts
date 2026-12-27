import { test } from '@e2e-dev/mobile'
import { decodeProject, incomingKey, parseTransferCode } from '@trimo/core'
import { expect } from 'e2e'
import { freshApp, mediaOptimized } from './support/app.ts'
import { openFixtureProject } from './support/project.ts'
import {
  captionProject,
  connectPhone,
  forwardPhone,
} from './support/transfer.ts'

test.beforeEach(async ({ app, device, screen }) => {
  await freshApp({ app, device, screen })
})

test('a project sent from a PC arrives on the phone and opens', async ({
  device,
  screen,
}) => {
  await screen.getByTestId('home-more').tap()
  await screen.getByTestId('connect-pc').tap()
  const code = screen.getByTestId('transfer-code')
  await expect(code).toBeVisible()
  const phone = await connectPhone(device, await codeText(code))
  try {
    const info = await phone.client.info()
    expect(info.platform).toBe('android')
    expect(info.offer).toBeNull()
    expect(info.decoders.some((decoder) => decoder.codec === 'avc')).toBe(true)

    const project = captionProject('From PC')
    const reply = await phone.client.incoming(project.manifest)
    expect(reply._tag).toBe('Accepted')
    if (reply._tag !== 'Accepted')
      throw new Error('The project was not accepted')
    const { id } = reply
    const projectUpload = await phone.client.upload(
      incomingKey(id, 'project.json'),
      project.files['project.json'],
      0
    )
    expect(projectUpload.status).toBe(200)

    const media = project.files['media/a.mp4']
    const half = Math.floor(media.length / 2)
    const first = await phone.client.upload(
      incomingKey(id, 'media/a.mp4'),
      media.subarray(0, half),
      0
    )
    expect(first.status).toBe(200)
    await expect
      .poll(() => phone.client.status(id))
      .toMatchObject({
        _tag: 'Receiving',
        received: { 'media/a.mp4': half },
      })

    const wrongOffset = await phone.client.upload(
      incomingKey(id, 'media/a.mp4'),
      media.subarray(half, Math.min(half + 256 * 1024, media.length)),
      half + 1
    )
    expect(wrongOffset.status).toBe(409)
    expect(await wrongOffset.json()).toEqual({ received: half })
    const second = await phone.client.upload(
      incomingKey(id, 'media/a.mp4'),
      media.subarray(half),
      half
    )
    expect(second.status).toBe(200)

    await phone.client.commit(id)
    await expect
      .poll(() => phone.client.status(id), { timeout: 120_000 })
      .toMatchObject({ _tag: 'Done', result: 'Ok' })
    await expect(
      screen.getByText('Project received.', { exact: false })
    ).toBeVisible()
    await screen.getByTestId('transfer-open-project').tap()
    await expect(screen.getByTestId('timecode')).toBeVisible({
      timeout: 60_000,
    })
    await mediaOptimized(screen)
    await screen.getByRole('button', 'Close').tap()
    await expect(screen.getByRole('button', 'From PC')).toBeVisible()
  } finally {
    phone.close()
  }
})

test('a project on the phone can be pulled by a PC', async ({
  device,
  screen,
}) => {
  await openFixtureProject(device, screen, 'captions')
  await screen.getByRole('button', 'Close').tap()
  await screen.getByRole('button', 'More options for Captions').tap()
  await screen.getByRole('menuitem', 'Send to PC').tap()
  const code = screen.getByTestId('transfer-code')
  await expect(code).toBeVisible()
  const phone = await connectPhone(device, await codeText(code))
  try {
    const info = await phone.client.info()
    expect(info.offer?.name).toBe('Captions')
    expect(info.offer?.files.map((file) => file.path)).toEqual(
      expect.arrayContaining(['project.json', 'media/a.mp4'])
    )
    const projectFile = await phone.client.download('offer/project.json')
    expect(projectFile.response.status).toBe(200)
    const project = decodeProject(new TextDecoder().decode(projectFile.bytes))
    expect(project._tag).toBe('Ok')
    if (project._tag !== 'Ok') throw new Error('The offered project is invalid')
    expect(project.project.name).toBe('Captions')

    const manifest = info.offer
    if (!manifest) throw new Error('The phone did not offer a project')
    for (const file of manifest.files.filter(
      (entry) => entry.path !== 'project.json'
    )) {
      const middle = Math.floor(file.bytes / 2)
      const first = await phone.client.download(
        `offer/${file.path}`,
        `bytes=0-${middle - 1}`
      )
      const second = await phone.client.download(
        `offer/${file.path}`,
        `bytes=${middle}-`
      )
      expect(first.response.status).toBe(206)
      expect(second.response.status).toBe(206)
      expect(first.bytes.length + second.bytes.length).toBe(file.bytes)
    }
    await expect(screen.getByTestId('transfer-status')).toHaveText(
      'Project sent.'
    )
  } finally {
    phone.close()
  }
})

test('five wrong codes lock pairing until a new code', async ({
  device,
  screen,
}) => {
  await screen.getByTestId('home-more').tap()
  await screen.getByTestId('connect-pc').tap()
  const code = screen.getByTestId('transfer-code')
  await expect(code).toBeVisible()
  const original = await codeText(code)
  const secret = parseTransferCode(original)?.secret
  if (!secret) throw new Error('The displayed transfer code is invalid')
  const wrongSecret = `${secret[0] === '0' ? '1' : '0'}${secret.slice(1)}`
  const phone = forwardPhone(device, original)
  try {
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const result = await phone.pair(wrongSecret)
      expect(result.response.status).toBe(403)
    }
    await expect(screen.getByTestId('transfer-status')).toHaveText(
      'The code was guessed incorrectly too many times.'
    )
    const locked = await phone.pair(wrongSecret)
    expect(locked.response.status).toBe(429)
    await screen.getByRole('button', 'New code').tap()
    await expect.poll(() => code.textContent()).not.toBe(original)
    phone.close()
    const restarted = await connectPhone(device, await codeText(code))
    try {
      expect((await restarted.client.info()).protocol).toBe(1)
    } finally {
      restarted.close()
    }
  } finally {
    phone.close()
  }
})

test('the phone serves its own page for browsers without the editor', async ({
  device,
  screen,
}) => {
  await screen.getByTestId('home-more').tap()
  await screen.getByTestId('connect-pc').tap()
  const code = screen.getByTestId('transfer-code')
  await expect(code).toBeVisible()
  const phone = forwardPhone(device, await codeText(code))
  try {
    const page = await fetch(`${phone.baseUrl}/`)
    expect(page.status).toBe(200)
    expect(await page.text()).toContain('Connect to your phone')
    const unauthorized = await fetch(`${phone.baseUrl}/v1/rpc/info`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
    })
    expect(unauthorized.status).toBe(401)
  } finally {
    phone.close()
  }
})

const codeText = async (locator: {
  textContent: () => Promise<string | null>
}) => {
  const value = await locator.textContent()
  if (!value) throw new Error('The transfer code is not visible')
  return value
}
