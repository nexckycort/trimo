import { describe, expect, it } from 'bun:test'
import { projectList } from './model'

describe('agent project listing', () => {
  it('returns the project entries', () => {
    expect(
      projectList([
        {
          id: 'p1',
          name: 'Cut',
          durationUs: 1,
          clipCount: 2,
          updatedAt: 3,
          openedAt: 4,
        },
      ])
    ).toEqual({
      projects: [
        {
          id: 'p1',
          name: 'Cut',
          durationUs: 1,
          clipCount: 2,
          updatedAt: 3,
          openedAt: 4,
        },
      ],
    })
  })
})
