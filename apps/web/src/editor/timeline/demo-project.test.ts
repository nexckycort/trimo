import { expect, test } from 'bun:test'
import { projectDurationUs } from '@trimo/core'
import { demoProject } from './demo-project'

test('the demo project fills every lane', () => {
  const project = demoProject()
  expect(project.clips.some((clip) => clip.transition)).toBe(true)
  expect(project.overlays).not.toBeEmpty()
  expect(project.audioClips).not.toBeEmpty()
  expect(project.texts).not.toBeEmpty()
  expect(project.filters).not.toBeEmpty()
  expect(project.markers).not.toBeEmpty()
  expect(projectDurationUs(project)).toBeGreaterThan(180_000_000)
})
