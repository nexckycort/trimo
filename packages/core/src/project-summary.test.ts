import { describe, expect, test } from 'bun:test'
import {
  projectWith,
  textOverlay,
  videoAsset,
} from './fixtures.test-support.ts'
import {
  decodeProject,
  decodeProjectSummary,
  encodeProject,
} from './project-file.ts'

describe('project summaries', () => {
  test('carry what the projects list shows', () => {
    const project = projectWith(videoAsset('a', 2_000_000))

    expect(decodeProjectSummary(encodeProject(project))).toEqual({
      _tag: 'Ok',
      summary: {
        id: project.id,
        name: project.name,
        updatedAt: project.updatedAt,
        assets: project.assets,
        clips: project.clips,
      },
    })
  })

  test('skip the texts, so a project lists even if one would not open', () => {
    const project = projectWith(videoAsset('a', 2_000_000))
    const json = JSON.stringify({
      ...project,
      texts: [{ ...textOverlay('t', 0, 1_000_000), color: 'red' }],
    })

    expect(decodeProject(json)._tag).toBe('Corrupt')
    expect(decodeProjectSummary(json)._tag).toBe('Ok')
  })

  test('report newer, garbage and invalid-clip files like a full decode', () => {
    const project = projectWith(videoAsset('a', 2_000_000))

    expect(
      decodeProjectSummary(JSON.stringify({ ...project, version: 99 }))
    ).toEqual({ _tag: 'FromNewerVersion', version: 99 })
    expect(decodeProjectSummary('not json')._tag).toBe('Corrupt')
    expect(
      decodeProjectSummary(
        JSON.stringify({
          ...project,
          clips: [{ ...project.clips[0], inUs: -5 }],
        })
      )._tag
    ).toBe('Corrupt')
  })

  test('migrate a version 1 file before reading its clips', async () => {
    const json = await Bun.file(
      new URL(
        '../fixtures/projects/v1/two-clips-and-a-photo.json',
        import.meta.url
      )
    ).text()

    const decoded = decodeProjectSummary(json)

    expect(decoded._tag).toBe('Ok')
    if (decoded._tag !== 'Ok') return
    expect(decoded.summary.clips.map((clip) => clip.speed)).toEqual([1, 1, 1])
  })
})
