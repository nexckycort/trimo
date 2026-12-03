import { describe, expect, test } from 'bun:test'
import {
  overlayOn,
  projectWith,
  textOverlay,
  videoAsset,
} from './fixtures.test-support.ts'
import { decodeProject, encodeProject } from './project-file.ts'

describe('project files', () => {
  test('round-trip through JSON', () => {
    const project = projectWith(videoAsset('a', 1_000_000))

    expect(decodeProject(encodeProject(project))).toEqual({
      _tag: 'Ok',
      project,
      migratedFrom: null,
    })
  })

  test('a file from a newer app version is reported, not dropped', () => {
    const json = JSON.stringify({ ...projectWith(), version: 99 })

    expect(decodeProject(json)).toEqual({
      _tag: 'FromNewerVersion',
      version: 99,
    })
  })

  test('garbage and invalid values are corrupt', () => {
    expect(decodeProject('not json')._tag).toBe('Corrupt')
    expect(decodeProject('{"version":"1"}')._tag).toBe('Corrupt')

    const negative = projectWith(videoAsset('a', 1_000_000))
    const json = JSON.stringify({
      ...negative,
      clips: [{ ...negative.clips[0], inUs: -5 }],
    })
    expect(decodeProject(json)._tag).toBe('Corrupt')
  })

  test('a version 1 file migrates without losing its clips', async () => {
    const json = await Bun.file(
      new URL(
        '../fixtures/projects/v1/two-clips-and-a-photo.json',
        import.meta.url
      )
    ).text()

    const decoded = decodeProject(json)

    expect(decoded._tag).toBe('Ok')
    if (decoded._tag !== 'Ok') return
    expect(decoded.migratedFrom).toBe(1)
    expect(decoded.project.version).toBe(2)
    expect(decoded.project.texts).toEqual([])
    expect(decoded.project.audioClips).toEqual([])
    expect(decoded.project.overlays).toEqual([])
    expect(decoded.project.clips).toEqual([
      {
        id: 'c1',
        assetId: 'a1',
        inUs: 0,
        outUs: 5_000_000,
        volume: 1,
        filter: null,
      },
      {
        id: 'c3',
        assetId: 'a1',
        inUs: 5_000_000,
        outUs: 12_480_000,
        volume: 1,
        filter: null,
      },
      {
        id: 'c2',
        assetId: 'a2',
        inUs: 0,
        outUs: 3_000_000,
        volume: 1,
        filter: null,
      },
    ])
  })

  test('overlay transforms are validated', () => {
    const overlay = overlayOn('o', 'a', 0, 500_000)
    const project = projectWith(videoAsset('a', 1_000_000))
    const encode = (scale: number) =>
      JSON.stringify({
        ...project,
        overlays: [{ ...overlay, transform: { ...overlay.transform, scale } }],
      })

    expect(decodeProject(encode(1))._tag).toBe('Ok')
    expect(decodeProject(encode(0))._tag).toBe('Corrupt')
  })

  test('text colors and volumes are validated', () => {
    const project = projectWith(videoAsset('a', 1_000_000))
    const loud = JSON.stringify({
      ...project,
      clips: [{ ...project.clips[0], volume: 2 }],
    })
    const badColor = JSON.stringify({
      ...project,
      texts: [{ ...textOverlay('t', 0, 1), color: 'red' }],
    })

    expect(decodeProject(loud)._tag).toBe('Corrupt')
    expect(decodeProject(badColor)._tag).toBe('Corrupt')
  })
})
