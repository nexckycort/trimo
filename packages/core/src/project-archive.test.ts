import { describe, expect, test } from 'bun:test'
import { addAudioClip } from './audio.ts'
import {
  audioAsset,
  imageAsset,
  projectWith,
  videoAsset,
} from './fixtures.test-support.ts'
import { addProjectFont } from './font-library.ts'
import { addLut } from './look.ts'
import { fromProjectArchive, toProjectArchive } from './project-archive.ts'
import { encodeProject } from './project-file.ts'
import type { Asset } from './project.ts'
import { addText, styleText } from './text.ts'
import { deleteClip } from './timeline.ts'

const INFO = { appVersion: '1.2.0', now: 1_700_000_000_000 }

const MEDIA_DIR = 'file:///data/documents/media/'

const LUT_DIR = 'file:///data/documents/luts/'

const FONT_DIR = 'file:///data/documents/fonts/'

const project = addAudioClip(
  projectWith(videoAsset('a', 2_000_000), imageAsset('b')),
  audioAsset('m', 3_000_000),
  'music',
  0
)

const graded = addLut(project, {
  id: 'teal',
  uri: 'file:///data/documents/luts/teal.cube',
  name: 'Teal',
  size: 33,
})

const importArchive = (
  archive: ReturnType<typeof toProjectArchive>,
  overrides: Partial<Parameters<typeof fromProjectArchive>[0]> = {}
) =>
  fromProjectArchive({
    manifest: archive.manifest,
    project: archive.project,
    files: [
      'manifest.json',
      'project.json',
      ...archive.media.map((entry) => entry.path),
    ],
    mediaDirUri: MEDIA_DIR,
    lutDirUri: LUT_DIR,
    fontDirUri: FONT_DIR,
    isTaken: () => false,
    newId: () => 'fresh',
    now: 42,
    ...overrides,
  })

describe('toProjectArchive', () => {
  test('packs every referenced asset under media/ with its extension', () => {
    expect(toProjectArchive(project, INFO).media).toEqual([
      { path: 'media/a.mp4', uri: 'file:///media/a.mp4' },
      { path: 'media/b.jpg', uri: 'file:///media/b.jpg' },
      { path: 'media/m.m4a', uri: 'file:///media/m.m4a' },
    ])
  })

  test('rewrites asset URIs to the paths inside the archive', () => {
    const packed = JSON.parse(toProjectArchive(project, INFO).project)

    expect(packed.assets.a.uri).toBe('media/a.mp4')
    expect(packed.clips).toEqual(JSON.parse(encodeProject(project)).clips)
  })

  test('leaves out assets no item uses', () => {
    const unused = deleteClip(project, 'clip-b')

    expect(
      toProjectArchive(unused, INFO).media.map((entry) => entry.path)
    ).toEqual(['media/a.mp4', 'media/m.m4a'])
  })

  test('a file without an extension keeps none', () => {
    const bare: Asset = {
      ...videoAsset('c', 1_000_000),
      uri: 'file:///media/c',
    }

    expect(toProjectArchive(projectWith(bare), INFO).media[0]?.path).toBe(
      'media/c'
    )
  })

  test('gallery media gets an extension from its kind', () => {
    const gallery: Asset = {
      ...videoAsset('c', 1_000_000),
      uri: 'content://media/picker/0/provider/media/42',
    }

    expect(toProjectArchive(projectWith(gallery), INFO).media[0]).toEqual({
      path: 'media/c.mp4',
      uri: gallery.uri,
    })
  })

  test('a video from the iOS photo library is packed as QuickTime', () => {
    const photos: Asset = {
      ...videoAsset('c', 1_000_000),
      uri: 'ph://9F983DBA-EC35-42B8-8773-B597CF782EDD/L0/001',
    }

    expect(toProjectArchive(projectWith(photos), INFO).media[0]?.path).toBe(
      'media/c.mov'
    )
  })

  test('writes a manifest with the format and app versions', () => {
    expect(JSON.parse(toProjectArchive(project, INFO).manifest)).toEqual({
      format: 'trimo-project',
      formatVersion: 1,
      appVersion: '1.2.0',
      createdAt: INFO.now,
    })
  })
})

describe('fromProjectArchive', () => {
  test('round-trips a project with URIs pointing into the media folder', () => {
    const imported = importArchive(toProjectArchive(project, INFO))

    if (imported._tag !== 'Ok') throw new Error(imported._tag)
    expect(imported.project.assets.a?.uri).toBe(`${MEDIA_DIR}a.mp4`)
    expect(imported.project.clips).toEqual(project.clips)
    expect(imported.project.updatedAt).toBe(42)
    expect(imported.media).toContainEqual({
      path: 'media/m.m4a',
      uri: `${MEDIA_DIR}m.m4a`,
    })
  })

  test('keeps the project id when it is free', () => {
    const imported = importArchive(toProjectArchive(project, INFO))

    expect(imported._tag === 'Ok' && imported.project.id).toBe(project.id)
  })

  test('assigns a new id when the project already exists', () => {
    const imported = importArchive(toProjectArchive(project, INFO), {
      isTaken: (id) => id === project.id,
    })

    expect(imported._tag === 'Ok' && imported.project.id).toBe('fresh')
  })

  test('a zip without a manifest is not a project', () => {
    const imported = importArchive(toProjectArchive(project, INFO), {
      manifest: null,
    })

    expect(imported._tag).toBe('NotAProject')
  })

  test('a newer archive format is reported', () => {
    const archive = toProjectArchive(project, INFO)
    const manifest = JSON.stringify({
      ...JSON.parse(archive.manifest),
      formatVersion: 2,
    })

    expect(importArchive(archive, { manifest })._tag).toBe('FromNewerVersion')
  })

  test('a project from a newer app version is reported', () => {
    const archive = toProjectArchive(project, INFO)
    const newer = JSON.stringify({
      ...JSON.parse(archive.project),
      version: 99,
    })

    expect(importArchive(archive, { project: newer })._tag).toBe(
      'FromNewerVersion'
    )
  })

  test('a missing media file makes the archive corrupt', () => {
    const imported = importArchive(toProjectArchive(project, INFO), {
      files: ['manifest.json', 'project.json', 'media/a.mp4'],
    })

    expect(imported._tag).toBe('Corrupt')
  })

  test('an asset pointing outside the media folder is rejected', () => {
    const archive = toProjectArchive(project, INFO)
    const packed = JSON.parse(archive.project)
    packed.assets.a.uri = '../../a.mp4'

    expect(
      importArchive(archive, {
        project: JSON.stringify(packed),
        files: ['../../a.mp4', 'media/b.jpg', 'media/m.m4a'],
      })._tag
    ).toBe('Corrupt')
  })

  test('an unsafe asset id is rejected', () => {
    const unsafe: Asset = {
      ...videoAsset('../x', 1_000_000),
      uri: 'file:///media/x.mp4',
    }
    const archive = toProjectArchive(projectWith(unsafe), INFO)

    expect(importArchive(archive)._tag).toBe('Corrupt')
  })

  test('a damaged project file is corrupt', () => {
    expect(
      importArchive(toProjectArchive(project, INFO), { project: '{' })._tag
    ).toBe('Corrupt')
  })

  test('packs the LUTs under luts/ and points the project at them', () => {
    const archive = toProjectArchive(graded, INFO)

    expect(archive.media).toContainEqual({
      path: 'luts/teal.cube',
      uri: 'file:///data/documents/luts/teal.cube',
    })
    expect(JSON.parse(archive.project).luts.teal.uri).toBe('luts/teal.cube')
  })

  test('an imported LUT lands in the LUT folder', () => {
    const imported = importArchive(toProjectArchive(graded, INFO))

    if (imported._tag !== 'Ok') throw new Error(imported._tag)
    expect(imported.project.luts?.teal?.uri).toBe(`${LUT_DIR}teal.cube`)
    expect(imported.media).toContainEqual({
      path: 'luts/teal.cube',
      uri: `${LUT_DIR}teal.cube`,
    })
  })

  test('a LUT outside the archive is rejected', () => {
    const archive = toProjectArchive(graded, INFO)
    const packed = JSON.parse(archive.project)
    packed.luts.teal.uri = 'file:///etc/passwd'

    expect(
      importArchive(archive, { project: JSON.stringify(packed) })._tag
    ).toBe('Corrupt')
  })

  test('a LUT missing from the archive is rejected', () => {
    const archive = toProjectArchive(graded, INFO)

    expect(
      importArchive(archive, {
        files: archive.media
          .map((entry) => entry.path)
          .filter((path) => !path.startsWith('luts/'))
          .concat('manifest.json', 'project.json'),
      })._tag
    ).toBe('Corrupt')
  })

  test('an unsafe LUT id is rejected', () => {
    const archive = toProjectArchive(
      addLut(project, {
        id: '../x',
        uri: 'file:///x.cube',
        name: 'X',
        size: 33,
      }),
      INFO
    )

    expect(importArchive(archive)._tag).toBe('Corrupt')
  })
})

describe('imported fonts', () => {
  const brand = {
    id: 'imported-1',
    name: 'Brand',
    uri: 'file:///data/documents/fonts/imported-1.otf',
  }
  const titled = addProjectFont(addText(project, 'title', 0, 'Hi'), brand)
  const styled = styleText(titled, 'title', { font: brand.id })

  test('a font in use travels with the project', () => {
    const archive = toProjectArchive(styled, INFO)
    expect(archive.media.at(-1)).toEqual({
      path: 'fonts/imported-1.otf',
      uri: brand.uri,
    })
    const imported = importArchive(archive)
    if (imported._tag !== 'Ok') throw new Error(imported._tag)
    expect(imported.project.fonts).toEqual({
      'imported-1': { ...brand, uri: `${FONT_DIR}imported-1.otf` },
    })
  })

  test('an unused font is left out', () => {
    expect(
      toProjectArchive(titled, INFO).media.some((entry) =>
        entry.path.startsWith('fonts/')
      )
    ).toBe(false)
  })

  test('an archive without the font file is corrupt', () => {
    const archive = toProjectArchive(styled, INFO)
    expect(
      importArchive(archive, {
        files: archive.media
          .map((entry) => entry.path)
          .filter((path) => path !== 'fonts/imported-1.otf')
          .concat('manifest.json', 'project.json'),
      })
    ).toEqual({ _tag: 'Corrupt' })
  })
})
