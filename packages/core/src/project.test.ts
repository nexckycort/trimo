import { describe, expect, test } from 'bun:test'
import { projectWith, videoAsset } from './fixtures.test-support.ts'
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
})
