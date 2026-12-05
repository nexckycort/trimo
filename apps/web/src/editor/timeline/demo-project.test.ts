import { expect, test } from 'bun:test'
import { projectDurationUs } from '@trimo/core'
import { demoProject } from './demo-project'

test('the demo project fills every lane', () => {
  const project = demoProject()
  expect(project.clips).toHaveLength(50)
  expect(project.clips.some((clip) => clip.transition)).toBe(true)
  expect(project.overlays).toHaveLength(3)
  expect(project.audioClips).toHaveLength(2)
  expect(project.texts).toHaveLength(3)
  expect(project.filters).toHaveLength(2)
  expect(project.markers).toHaveLength(4)
  expect(projectDurationUs(project)).toBeGreaterThan(180_000_000)
})
