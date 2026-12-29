import { expect, test } from 'bun:test'
import { createProject, encodeProject } from '@trimo/core'
import { recoverSavedProject, verifyProjectSave } from './project-recovery'

const project = (now: number, id = 'p') =>
  createProject({ id, name: 'Draft', now })

test.each([1, 3])(
  'only a newer pending save supersedes undo history at %s',
  async (now) => {
    const previous = project(2)

    const result = await recoverSavedProject('p', previous, async () =>
      encodeProject(project(now))
    )
    expect(result?.updatedAt).toBe(Math.max(now, 2))
  }
)

test('skip truncated, foreign and unreadable saves before a valid backup', async () => {
  const result = await recoverSavedProject('p', null, async (suffix) => {
    if (suffix === '.json.tmp') return '{'
    if (suffix === '.v6.backup') return encodeProject(project(4, 'other'))
    if (suffix === '.v5.backup') throw new Error('unreadable')
    if (suffix === '.v4.backup') return encodeProject(project(1))
    return null
  })
  expect(result?.id).toBe('p')
  expect(await recoverSavedProject('p', null, async () => null)).toBeNull()
})

test('a truncated, invalid or mismatched save cannot replace the project', () => {
  const json = encodeProject(project(1))
  expect(() => verifyProjectSave(json, 'p')).not.toThrow()
  for (const value of [
    json.slice(0, -1),
    '{}',
    encodeProject(project(1, 'other')),
  ])
    expect(() => verifyProjectSave(value, 'p')).toThrow()
})
