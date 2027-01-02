import { expect, test } from 'bun:test'
import {
  addVideoAudio,
  createProject,
  encodeProject,
  projectProblem,
} from '@trimo/core'
import { pickedAsset } from './picked-asset'

test('the sound of a video with a fractional length leaves a project that saves', () => {
  const asset = pickedAsset(
    {
      uri: 'ph://video',
      kind: 'video',
      durationUs: 10_033_333.333333334,
      width: 1080,
      height: 1920,
    },
    'asset'
  )
  expect(asset.durationUs).toBe(10_033_333)
  const project = addVideoAudio(
    createProject({ id: 'p', name: 'Test', now: 1 }),
    asset,
    'sound',
    1000
  )
  expect(project.audioClips).toHaveLength(1)
  expect(projectProblem(encodeProject(project))).toBeNull()
})
