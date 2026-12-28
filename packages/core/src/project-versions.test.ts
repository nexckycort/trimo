import { describe, expect, test } from 'bun:test'
import { readdirSync } from 'node:fs'
import { decodeProject } from './project-file.ts'
import { PROJECT_VERSION } from './project.ts'

const fixtures = new URL('../fixtures/projects/', import.meta.url)

const FROZEN: Record<string, string> = {
  'v1/two-clips-and-a-photo.json':
    '8b4ae258e677d0744df58af2d7c8ef1d80014f3db128345c98f4f5e4ba52e451',
  'v2/adjusted-clip-and-overlay.json':
    '63e73bb3a61d95c6e5182519d71d5256d6aa2373d87273cbbd8db025c6e0d1ba',
  'v2/three-audio-rows.json':
    '2e4aabce1194fb02398fe1c452a589cbbad57b996d789f42de10a531ec671e77',
  'v3/masked-overlay.json':
    '994a495c6ce185774453f32559e5f1af6998761af25f6599be1affe8b086bbfa',
  'v4/texts-and-mask.json':
    'f337231de24d7606f2e9336077be93c307ce7816416482b08aabde4812f4eaa1',
  'v5/keyframed-clip.json':
    '9e07eaee6916365f2a21681f0cb44b9380a69ed14bd3b87c83c76b33782e5f04',
  'v6/captions.json':
    'c9669ec17e3ca2efc8badd8e9582b8967bf0aaaf991f369635fdb35561d1f07f',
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
