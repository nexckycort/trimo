import { describe, expect, test } from 'bun:test'
import {
  overlayOn,
  projectWith,
  textOverlay,
  videoAsset,
} from './fixtures.test-support.ts'
import { decodeProject, encodeProject } from './project-file.ts'

const textKeyframe = (offsetUs: number) => ({
  offsetUs,
  x: 0.5,
  y: 0.5,
  size: 0.06,
  easing: 'linear' as const,
})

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
    expect(decoded.project.markers).toEqual([])
    expect(decoded.project.background).toEqual({
      kind: 'color',
      color: '#000000',
    })
    expect(decoded.project.clips).toEqual([
      {
        id: 'c1',
        assetId: 'a1',
        inUs: 0,
        outUs: 5_000_000,
        volume: 1,
        filter: null,
        fadeInUs: 0,
        fadeOutUs: 0,
        speed: 1,
        reversed: null,
        transform: { x: 0.5, y: 0.5, scale: 1, rotation: 0, opacity: 1 },
        crop: { left: 0, top: 0, right: 0, bottom: 0 },
        flipX: false,
        flipY: false,
        keyframes: [],
      },
      {
        id: 'c3',
        assetId: 'a1',
        inUs: 5_000_000,
        outUs: 12_480_000,
        volume: 1,
        filter: null,
        fadeInUs: 0,
        fadeOutUs: 0,
        speed: 1,
        reversed: null,
        transform: { x: 0.5, y: 0.5, scale: 1, rotation: 0, opacity: 1 },
        crop: { left: 0, top: 0, right: 0, bottom: 0 },
        flipX: false,
        flipY: false,
        keyframes: [],
      },
      {
        id: 'c2',
        assetId: 'a2',
        inUs: 0,
        outUs: 3_000_000,
        volume: 1,
        filter: null,
        fadeInUs: 0,
        fadeOutUs: 0,
        speed: 1,
        reversed: null,
        transform: { x: 0.5, y: 0.5, scale: 1, rotation: 0, opacity: 1 },
        crop: { left: 0, top: 0, right: 0, bottom: 0 },
        flipX: false,
        flipY: false,
        keyframes: [],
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

  test('text animations and strokes are validated', () => {
    const project = projectWith(videoAsset('a', 1_000_000))
    const text = textOverlay('t', 0, 1_000_000)
    const encode = (patch: object) =>
      JSON.stringify({ ...project, texts: [{ ...text, ...patch }] })

    expect(
      decodeProject(
        encode({
          animIn: { kind: 'typewriter', durationUs: 500_000 },
          stroke: { color: '#000000', width: 0.1 },
          align: 'right',
        })
      )._tag
    ).toBe('Ok')
    expect(
      decodeProject(encode({ animIn: { kind: 'spin', durationUs: 1 } }))._tag
    ).toBe('Corrupt')
    expect(
      decodeProject(encode({ stroke: { color: 'black', width: 0.1 } }))._tag
    ).toBe('Corrupt')
    expect(decodeProject(encode({ align: 'justify' }))._tag).toBe('Corrupt')
  })
  test('keyframes round-trip and must be in ascending order', () => {
    const keyed = {
      ...projectWith(videoAsset('a', 1_000_000)),
      texts: [
        {
          ...textOverlay('t', 0, 1_000_000),
          keyframes: [textKeyframe(-200), textKeyframe(0), textKeyframe(500)],
        },
      ],
    }
    const unordered = JSON.stringify({
      ...keyed,
      texts: [
        { ...keyed.texts[0], keyframes: [textKeyframe(5), textKeyframe(5)] },
      ],
    })

    expect(decodeProject(encodeProject(keyed))).toEqual({
      _tag: 'Ok',
      project: keyed,
      migratedFrom: null,
    })
    expect(decodeProject(unordered)._tag).toBe('Corrupt')
  })
})
