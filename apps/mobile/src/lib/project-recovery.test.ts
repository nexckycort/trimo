import { expect, test } from 'bun:test'
import { createProject, encodeProject } from '@trimo/core'
import {
  recoverSavedProject,
  stageProject,
  verifyProjectSave,
} from './project-recovery'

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

test('a pending history restores only valid undo steps belonging to the project', async () => {
  const history = JSON.stringify({
    version: 1,
    updatedAt: 5,
    past: [encodeProject(project(2)), encodeProject(project(3, 'other')), '{'],
    future: [encodeProject(project(6))],
  })
  const read = async (suffix: string) =>
    suffix === '.history.tmp' ? history : null
  expect((await recoverSavedProject('p', null, read))?.updatedAt).toBe(2)
  expect(await recoverSavedProject('foreign', null, read)).toBeNull()
  expect((await recoverSavedProject('p', project(4), read))?.updatedAt).toBe(4)
})

test('rewrite short saves once and never promote persistent corruption', async () => {
  const json = encodeProject(project(1))
  let writes = 0
  const file = {
    write: () => {
      writes++
    },
    text: async () => (writes === 2 ? json : '{'),
  }
  await stageProject('p', json, file)
  expect(writes).toBe(2)
  await expect(stageProject('p', json, file)).rejects.toThrow(
    'Incomplete project write'
  )
  expect(writes).toBe(4)
  await expect(
    stageProject('p', '{}', { ...file, text: async () => '{}' })
  ).rejects.toThrow('validation')
})
