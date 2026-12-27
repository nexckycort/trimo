import { expect, test } from 'bun:test'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { decodeProject } from '@trimo/core'
import { entryText, readZipEntries } from '@trimo/core/project-zip'
import { type Fixture, writeFixture } from './fixture.ts'

const unpack = async (fixture: Fixture) => {
  const dir = await mkdtemp(join(tmpdir(), 'trimo-fixture-'))
  try {
    const path = join(dir, 'fixture.trimo')
    await writeFixture(path, fixture)
    const archive = Bun.file(path)
    const entries = await readZipEntries(archive)
    const project = entries.find((entry) => entry.name === 'project.json')
    if (!project) throw new Error('Missing project.json')
    const result = decodeProject(await entryText(archive, project))
    if (result._tag !== 'Ok') throw new Error('Invalid fixture')
    const names = entries.map((entry) => entry.name)
    expect(names).toContain('manifest.json')
    for (const asset of Object.values(result.project.assets))
      expect(names).toContain(asset.uri)
    return result.project
  } finally {
    await rm(dir, { recursive: true })
  }
}

test('effects playback switches files at every cut and dissolves only between clips', async () => {
  const project = await unpack('effects')
  expect(
    new Set(project.clips.map((clip) => project.assets[clip.assetId]!.uri)).size
  ).toBe(6)
  expect(project.clips.map((clip) => clip.effect?.kind)).toEqual([
    'glitch',
    'vhs',
    'sparkle',
    'glitch',
    'vhs',
    'sparkle',
  ])
  expect(project.clips.map((clip) => clip.transition?.kind ?? null)).toEqual([
    'dissolve',
    'dissolve',
    'dissolve',
    'dissolve',
    'dissolve',
    null,
  ])
})

test('the short captions project keeps only the first two captions', async () => {
  const project = await unpack('captions-short')
  expect(project.id).toBe('e2e-captions-short')
  expect(project.texts.map((text) => text.id)).toEqual([
    'caption-1',
    'caption-2',
  ])
})
