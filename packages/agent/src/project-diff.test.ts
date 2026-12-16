import { describe, expect, test } from 'bun:test'
import { createProject } from '@trimo/core'
import { diffProjects, editChanges } from './project-diff.ts'

const withMarkers = (...ids: string[]) => ({
  ...createProject({ id: 'p', name: 'P', now: 0 }),
  markers: ids.map((id) => ({ id, timeUs: 0 })),
})

const markersDiff = (before: string[], after: string[]) =>
  diffProjects(withMarkers(...before), withMarkers(...after)).groups.find(
    (group) => group.group === 'markers'
  )

describe('diffProjects', () => {
  test('reports an appended item as added without a reorder', () => {
    expect(markersDiff(['a', 'b'], ['a', 'b', 'c'])).toMatchObject({
      added: ['c'],
      removed: [],
      orderChanged: false,
    })
  })

  test('reports a removed middle item without a reorder', () => {
    expect(markersDiff(['a', 'b', 'c'], ['a', 'c'])).toMatchObject({
      removed: ['b'],
      orderChanged: false,
    })
  })

  test('reports swapped items as a reorder', () => {
    expect(markersDiff(['a', 'b'], ['b', 'a'])?.orderChanged).toBe(true)
  })

  test('reports a reorder alongside an addition', () => {
    expect(markersDiff(['a', 'b'], ['c', 'b', 'a'])).toMatchObject({
      added: ['c'],
      orderChanged: true,
    })
  })
})

test('editChanges reports an append without a reorder', () => {
  expect(editChanges(withMarkers('a'), withMarkers('a', 'b')).groups).toEqual([
    {
      group: 'markers',
      added: ['b'],
      removed: [],
      changed: [],
      orderChanged: false,
    },
  ])
})
