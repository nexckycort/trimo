import { expect, test } from 'bun:test'
import { unreadableRow } from './project-list'

test('unreadable projects keep their file identity and can be opened from recents', () => {
  const row = unreadableRow(
    { name: 'draft.2.json', modificationTime: 42 },
    'Update needed'
  )
  expect(row.id).toBe('draft.2')
  expect(row.updatedAt).toBe(42)
  expect(row.unreadable).toBe('Update needed')
  expect(row.coverUri).toBeUndefined()
})
