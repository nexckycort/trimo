import { describe, expect, test } from 'bun:test'
import { readdirSync } from 'node:fs'
import { decodeProject } from './project-file.ts'
import { PROJECT_VERSION } from './project.ts'

const fixtures = new URL('../fixtures/projects/', import.meta.url)

const FROZEN: Record<string, string> = {
  'v1/two-clips-and-a-photo.json':
    '8b4ae258e677d0744df58af2d7c8ef1d80014f3db128345c98f4f5e4ba52e451',
}

const read = (name: string) => Bun.file(new URL(name, fixtures))

describe('project file versions', () => {
  test.each(
    Array.from({ length: PROJECT_VERSION - 1 }, (_, index) => index + 1)
  )(
    'every file of version %d migrates to the current version',
    async (version) => {
      const files = readdirSync(new URL(`v${version}/`, fixtures)).filter(
        (name) => name.endsWith('.json')
      )
      const decoded = await Promise.all(
        files.map(async (name) =>
          decodeProject(await read(`v${version}/${name}`).text())
        )
      )
      expect(files.length).toBeGreaterThan(0)
      expect(
        decoded.map(
          (file) =>
            file._tag === 'Ok' && [file.migratedFrom, file.project.version]
        )
      ).toEqual(files.map(() => [version, PROJECT_VERSION]))
    }
  )

  test('shipped fixtures are frozen', async () => {
    const names = readdirSync(fixtures, {
      recursive: true,
      encoding: 'utf8',
    }).filter((name) => name.endsWith('.json'))
    const hashes = await Promise.all(
      names.map(async (name) =>
        new Bun.CryptoHasher('sha256')
          .update(await read(name).bytes())
          .digest('hex')
      )
    )
    expect(
      Object.fromEntries(names.map((name, index) => [name, hashes[index]]))
    ).toEqual(FROZEN)
  })
})
