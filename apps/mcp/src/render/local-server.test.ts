import { expect, test } from 'bun:test'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { startRenderServer } from './local-server.js'

test('protects render inputs and output, and transfers bytes after authentication', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'trimo-render-'))
  const input = join(dir, 'video.mp4')
  const output = join(dir, 'output.part')
  await Bun.write(input, 'source bytes')
  const server = await startRenderServer({
    dist: dir,
    files: [input],
    manifest: {
      version: 1,
      archive: false,
      inputs: [{ name: 'video.mp4', mime: 'video/mp4' }],
      settings: {},
    },
    staging: output,
    event: () => {},
  })
  try {
    const url = new URL(server.url)
    const endpoint = (path: string) => new URL(path, url)
    const headers = { Authorization: `Bearer ${url.hash.slice(1)}` }
    expect((await fetch(endpoint('/manifest'))).status).toBe(403)
    expect((await fetch(endpoint('/inputs/0'))).status).toBe(403)
    expect(
      (await fetch(endpoint('/output'), { method: 'PUT', body: 'unwanted' }))
        .status
    ).toBe(403)
    const media = await fetch(endpoint('/inputs/0'), { headers })
    expect(media.headers.get('Cross-Origin-Embedder-Policy')).toBe(
      'require-corp'
    )
    expect(await media.text()).toBe('source bytes')
    expect(
      (
        await fetch(endpoint('/output'), {
          headers,
          method: 'PUT',
          body: 'render bytes',
        })
      ).status
    ).toBe(204)
    expect(await Bun.file(output).text()).toBe('render bytes')
    expect(
      (
        await fetch(endpoint('/output'), {
          headers,
          method: 'PUT',
          body: 'duplicate',
        })
      ).status
    ).toBe(404)
    expect(await Bun.file(output).text()).toBe('render bytes')
  } finally {
    await server.close()
    await rm(dir, { recursive: true, force: true })
  }
})
