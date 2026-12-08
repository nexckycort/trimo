import { describe, expect, test } from 'bun:test'
import { projectWith, videoAsset } from './fixtures.test-support.ts'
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

    expect(decoded._tag).toBe('Ok')
  })

  test('a damaged file is corrupt', () => {
    expect(decodeTemplate('{"version":1}')).toEqual({ _tag: 'Corrupt' })
    expect(decodeTemplate('nope')).toEqual({ _tag: 'Corrupt' })
  })
})
