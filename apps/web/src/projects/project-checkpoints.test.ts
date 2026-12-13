import { expect, test } from 'bun:test'
import { createProject, encodeProject } from '@trimo/core'
import { readCheckpoint } from './project-checkpoints'

test('validates checkpoint content and rejects snapshots from another project', () => {
  const project = createProject({ id: 'one', name: 'Example', now: 100 })
  const stored = JSON.stringify({
    name: 'Cut one',
    savedAt: 200,
    revision: 3,
    snapshot: encodeProject(project),
  })
  expect(readCheckpoint('one', stored)).toEqual({
    name: 'Cut one',
    savedAt: 200,
    revision: 3,
    project,
  })
  expect(readCheckpoint('two', stored)).toBeNull()
  expect(readCheckpoint('one', '{}')).toBeNull()
  expect(readCheckpoint('one', '{')).toBeNull()
  expect(
    readCheckpoint('one', stored.replace('"snapshot":', '"futureSnapshot":'))
  ).toBeNull()
})
