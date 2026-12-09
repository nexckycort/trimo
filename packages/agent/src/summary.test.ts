import { expect, test } from 'bun:test'
import { createProject } from '@trimo/core'
import { summarizeProject } from './summary.ts'

test('summarizes an empty project with its defaults', () => {
  const summary = summarizeProject(
    createProject({ id: 'p', name: 'Project', now: 0 })
  )
  expect(summary).toMatchObject({
    id: 'p',
    name: 'Project',
    durationUs: 0,
    clips: [],
    overlays: [],
    texts: [],
    audio: [],
    assets: [],
  })
})
