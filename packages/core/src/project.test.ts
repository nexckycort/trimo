import { describe, expect, test } from 'bun:test'
import {
  overlayOn,
  projectWith,
  textOverlay,
  videoAsset,
} from './fixtures.test-support.ts'
import { decodeProject, encodeProject } from './project-file.ts'
import { MAX_TRANSITION_US } from './project.ts'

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
    expect(decoded.project.version).toBe(7)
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
      decodeProject(encode({ animIn: { kind: 'twirl', durationUs: 1 } }))._tag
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

  test('empty and inverted ranges are corrupt', () => {
    const project = projectWith(videoAsset('a', 4_000_000))
    const clip = project.clips[0]
    const overlay = overlayOn('o', 'a', 0, 1_000_000)
    const audio = {
      id: 'm',
      assetId: 'a',
      startUs: 0,
      inUs: 0,
      outUs: 1_000_000,
      volume: 1,
      fadeInUs: 0,
      fadeOutUs: 0,
      track: 0,
    }
    const decode = (patch: object) =>
      decodeProject(JSON.stringify({ ...project, ...patch }))._tag

    expect(decode({ overlays: [overlay], audioClips: [audio] })).toBe('Ok')
    expect(decode({ clips: [{ ...clip, outUs: 0 }] })).toBe('Corrupt')
    expect(
      decode({
        clips: [{ ...clip, reversed: { assetId: 'a', inUs: 5, outUs: 5 } }],
      })
    ).toBe('Corrupt')
    expect(decode({ audioClips: [{ ...audio, inUs: 2_000_000 }] })).toBe(
      'Corrupt'
    )
    expect(decode({ overlays: [{ ...overlay, outUs: 0 }] })).toBe('Corrupt')
    expect(
      decode({
        overlays: [
          { ...overlay, cutout: { matteAssetId: 'a', inUs: 9, outUs: 3 } },
        ],
      })
    ).toBe('Corrupt')
    expect(decode({ texts: [textOverlay('t', 500, 500)] })).toBe('Corrupt')
  })

  test('duplicate ids in a collection are corrupt', () => {
    const project = projectWith(videoAsset('a', 4_000_000))
    const clip = project.clips[0]
    const decode = (patch: object) =>
      decodeProject(JSON.stringify({ ...project, ...patch }))._tag
    const overlay = overlayOn('o', 'a', 0, 1_000_000)
    const marker = { id: 'k', timeUs: 0 }

    expect(decode({ clips: [clip, clip] })).toBe('Corrupt')
    expect(
      decode({ texts: [textOverlay('t', 0, 1), textOverlay('t', 2, 3)] })
    ).toBe('Corrupt')
    expect(decode({ overlays: [overlay, overlay] })).toBe('Corrupt')
    expect(decode({ markers: [marker, { ...marker, timeUs: 5 }] })).toBe(
      'Corrupt'
    )
    expect(
      decode({
        audioClips: [1, 2].map(() => ({
          id: 'same',
          assetId: 'a',
          startUs: 0,
          inUs: 0,
          outUs: 1,
          volume: 1,
          fadeInUs: 0,
          fadeOutUs: 0,
          track: 0,
        })),
      })
    ).toBe('Corrupt')
  })

  test('an asset stored under another id is corrupt', () => {
    const project = projectWith(videoAsset('a', 4_000_000))

    expect(
      decodeProject(
        JSON.stringify({ ...project, assets: { b: videoAsset('a', 1) } })
      )._tag
    ).toBe('Corrupt')
  })

  test('a transition longer than the maximum is corrupt', () => {
    const project = projectWith(
      videoAsset('a', 10_000_000),
      videoAsset('b', 10_000_000)
    )
    const encode = (durationUs: number) =>
      JSON.stringify({
        ...project,
        clips: [
          { ...project.clips[0], transition: { kind: 'fade', durationUs } },
          project.clips[1],
        ],
      })

    expect(decodeProject(encode(MAX_TRANSITION_US))._tag).toBe('Ok')
    expect(decodeProject(encode(MAX_TRANSITION_US + 1))._tag).toBe('Corrupt')
  })

  test('the main track mute round-trips and must be a boolean', () => {
    const project = {
      ...projectWith(videoAsset('a', 1_000_000)),
      mainTrackMuted: true,
    }
    const json = encodeProject(project)

    expect(decodeProject(json)).toEqual({
      _tag: 'Ok',
      project,
      migratedFrom: null,
    })
    expect(
      decodeProject(json.replace('"mainTrackMuted":true', '"mainTrackMuted":1'))
        ._tag
    ).toBe('Corrupt')
  })

  test('filter segments round-trip and need a start before their end', () => {
    const project = {
      ...projectWith(videoAsset('a', 5_000_000)),
      filters: [
        {
          id: 'f1',
          startUs: 1_000_000,
          endUs: 3_000_000,
          kind: 'warm' as const,
          intensity: 0.5,
        },
      ],
    }
    const json = encodeProject(project)

    expect(decodeProject(json)).toEqual({
      _tag: 'Ok',
      project,
      migratedFrom: null,
    })
    expect(
      decodeProject(json.replace('"endUs":3000000', '"endUs":1000000'))._tag
    ).toBe('Corrupt')
  })
})

test('voice windows must be ordered and contain every detected range', () => {
  const project = projectWith(videoAsset('a', 1_000_000))
  for (const activity of [
    { fromUs: 20, toUs: 10, ranges: [] },
    { fromUs: 10, toUs: 20, ranges: [{ startUs: 9, endUs: 15 }] },
    { fromUs: 10, toUs: 20, ranges: [{ startUs: 15, endUs: 21 }] },
  ]) {
    const json = encodeProject({ ...project, voiceActivity: { a: activity } })
    expect(decodeProject(json)._tag).toBe('Corrupt')
  }
})
