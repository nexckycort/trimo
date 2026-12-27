import { expect, test } from 'bun:test'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { publishExclusive } from './publish.js'

test.each(['EPERM', 'ENOTSUP', 'EOPNOTSUPP'])(
  'publishes without overwriting when hard links fail with %s',
  async (code) => {
    const directory = await mkdtemp(join(tmpdir(), 'trimo-publish-'))
    try {
      const source = join(directory, 'output.part')
      const path = join(directory, 'output.mp4')
      const unsupported = async () => {
        throw Object.assign(new Error('Unsupported'), { code })
      }
      await Bun.write(source, 'render')
      await publishExclusive(source, path, unsupported)
      await Bun.write(source, 'replacement')
      await expect(
        publishExclusive(source, path, unsupported)
      ).rejects.toMatchObject({ code: 'EEXIST' })
      expect(await Bun.file(path).text()).toBe('render')
    } finally {
      await rm(directory, { recursive: true, force: true })
    }
  }
)
