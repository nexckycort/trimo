import { describe, expect, test } from 'bun:test'
import { projectWith, videoAsset } from './fixtures.test-support.ts'
import { PROJECT_VERSION } from './project.ts'
import { decodeTemplate, encodeTemplate } from './template-file.ts'
import { createTemplate } from './template.ts'

const template = createTemplate(projectWith(videoAsset('a', 2_000_000)), {
  id: 't1',
  name: 'Intro',
  now: 1,
})

describe('template files', () => {
  test('round-trip', () => {
    expect(decodeTemplate(encodeTemplate(template))).toEqual({
      _tag: 'Ok',
      template,
    })
  })

  test('a newer template version is reported, not dropped', () => {
    const json = JSON.stringify({ ...template, version: 99 })

    expect(decodeTemplate(json)).toEqual({
      _tag: 'FromNewerVersion',
      version: 99,
    })
  })

  test('a project from a newer app is reported too', () => {
    const json = JSON.stringify({
      ...template,
      project: { ...template.project, version: 99 },
    })

    expect(decodeTemplate(json)).toEqual({
      _tag: 'FromNewerVersion',
      version: 99,
    })
  })

  test('an older project inside a template is migrated', async () => {
    const v1 = await Bun.file(
      new URL(
        '../fixtures/projects/v1/two-clips-and-a-photo.json',
        import.meta.url
      )
    ).json()

    const decoded = decodeTemplate(JSON.stringify({ ...template, project: v1 }))

    if (decoded._tag !== 'Ok') throw new Error(decoded._tag)
    expect(decoded.template.project.version).toBe(PROJECT_VERSION)
    expect(
      decoded.template.project.clips.map((clip) => [clip.id, clip.speed])
    ).toEqual([
      ['c1', 1],
      ['c3', 1],
      ['c2', 1],
    ])
  })

  test('a damaged file is corrupt', () => {
    expect(decodeTemplate('{"version":1}')).toEqual({ _tag: 'Corrupt' })
    expect(decodeTemplate('nope')).toEqual({ _tag: 'Corrupt' })
  })
})
