import { describe, expect, test } from 'bun:test'
import { copyProject } from './project-copy.ts'
import { createProject } from './project.ts'

const original = {
  ...createProject({ id: 'a', name: 'Trip', now: 1 }),
  updatedAt: 5,
}

describe('copyProject', () => {
  test('gives the copy its own identity and timestamps', () => {
    const copy = copyProject(original, { id: 'b', name: 'Trip (copy)', now: 9 })
    expect(copy.id).toBe('b')
    expect(copy.name).toBe('Trip (copy)')
    expect(copy.createdAt).toBe(9)
    expect(copy.updatedAt).toBe(9)
  })

  test('keeps the content and shares it with the original', () => {
    const copy = copyProject(original, { id: 'b', name: 'x', now: 9 })
    expect(copy.assets).toBe(original.assets)
    expect(copy.clips).toBe(original.clips)
    expect(copy.canvas).toBe(original.canvas)
  })

  test('leaves the original untouched', () => {
    copyProject(original, { id: 'b', name: 'x', now: 9 })
    expect(original.id).toBe('a')
    expect(original.updatedAt).toBe(5)
  })
})
