import { describe, expect, test } from 'bun:test'
import { type Asset, createProject, insertClips } from '@trimo/core'
import {
  byLastOpened,
  decodeIndex,
  encodeIndex,
  type IndexEntry,
  indexEntry,
  needsThumbnail,
  projectIdOf,
  reconcile,
  staleIds,
  upsert,
} from './projects-index'

const video = (id: string, durationUs: number): Asset => ({
  id,
  uri: `media/${id}.mp4`,
  kind: 'video',
  durationUs,
  width: 1920,
  height: 1080,
})

const project = (id: string, updatedAt: number, assets: Asset[] = []) =>
  insertClips(
    { ...createProject({ id, name: `Project ${id}`, now: 0 }), updatedAt },
    assets.map((asset) => ({ clipId: `clip-${asset.id}`, asset })),
    0
  )

const entry = (id: string, openedAt: number): IndexEntry => ({
  ...indexEntry(project(id, openedAt)),
  openedAt,
})

describe('index entries', () => {
  test('carry what a card shows without decoding the project', () => {
    expect(
      indexEntry(
        project('a', 50, [video('v1', 2_000_000), video('v2', 3_000_000)])
      )
    ).toEqual({
      id: 'a',
      name: 'Project a',
      durationUs: 5_000_000,
      clipCount: 2,
      updatedAt: 50,
      openedAt: 50,
      cover: 'v1@0',
      thumbnail: null,
      thumbnailOf: null,
    })
  })

  test('keep when it was opened and its thumbnail across saves', () => {
    const previous = {
      ...entry('a', 900),
      thumbnail: 'thumbnails/a.webp',
      thumbnailOf: 'v1@0',
    }
    const next = indexEntry(
      project('a', 1000, [video('v1', 1_000_000)]),
      previous
    )
    expect(next.openedAt).toBe(900)
    expect(next.thumbnail).toBe('thumbnails/a.webp')
    expect(needsThumbnail(next)).toBe(false)
  })

  test('removing the last clip clears both thumbnail fields', () => {
    const previous = {
      ...indexEntry(project('a', 900, [video('v1', 1_000_000)])),
      thumbnail: 'thumbnails/a.webp',
      thumbnailOf: 'v1@0',
    }
    expect(indexEntry(project('a', 1000), previous)).toMatchObject({
      cover: null,
      thumbnail: null,
      thumbnailOf: null,
    })
  })
  test('need a new thumbnail when the first clip changes', () => {
    const previous = {
      ...entry('a', 900),
      thumbnail: 'thumbnails/a.webp',
      thumbnailOf: 'v1@0',
    }
    const next = indexEntry(
      project('a', 1000, [video('v2', 1_000_000)]),
      previous
    )
    expect(needsThumbnail(next)).toBe(true)
    expect(needsThumbnail(indexEntry(project('b', 0)))).toBe(false)
  })
})

describe('the index', () => {
  test('lists the last opened project first', () => {
    expect(
      byLastOpened([entry('a', 1), entry('b', 3), entry('c', 2)]).map(
        (item) => item.id
      )
    ).toEqual(['b', 'c', 'a'])
  })

  test('upserting replaces, adds and removes entries', () => {
    const projects = [entry('a', 2), entry('b', 1)]
    expect(
      upsert(projects, 'b', (current) =>
        current ? { ...current, openedAt: 5 } : null
      ).map((item) => item.id)
    ).toEqual(['b', 'a'])
    expect(
      upsert(projects, 'c', () => entry('c', 3)).map((item) => item.id)
    ).toEqual(['c', 'a', 'b'])
    expect(upsert(projects, 'a', () => null).map((item) => item.id)).toEqual([
      'b',
    ])
  })

  test('an unchanged entry keeps the same list', () => {
    const projects = [entry('a', 2)]
    expect(upsert(projects, 'a', (current) => current ?? null)).toBe(projects)
  })

  test('round-trips through its file and falls back to empty when damaged', () => {
    const projects = [entry('a', 2)]
    expect(decodeIndex(encodeIndex(projects))).toEqual(projects)
    expect(decodeIndex('{"version":1')).toEqual([])
    expect(decodeIndex(null)).toEqual([])
  })

  test('re-reads project files that are new or changed since it was written', () => {
    const saved = [entry('a', 3), entry('b', 2)]
    expect(
      staleIds(
        saved,
        [
          { id: 'a', lastModified: 100 },
          { id: 'b', lastModified: 250 },
          { id: 'new', lastModified: 50 },
        ],
        200
      )
    ).toEqual(['b', 'new'])
  })

  test('reconciles with the project files on disk', () => {
    const saved = [
      { ...entry('a', 3), thumbnail: 'thumbnails/a.webp' },
      entry('gone', 2),
    ]
    const changed = project('a', 9, [video('v1', 1_000_000)])
    const reconciled = reconcile(
      saved,
      ['a', 'new'],
      [changed, project('new', 1)]
    )
    expect(reconciled.map((item) => item.id)).toEqual(['a', 'new'])
    expect(reconciled[0]).toMatchObject({
      clipCount: 1,
      updatedAt: 9,
      openedAt: 3,
      thumbnail: 'thumbnails/a.webp',
    })
  })

  test('only project files name a project', () => {
    expect(projectIdOf('8f2c-11.json')).toBe('8f2c-11')
    expect(projectIdOf('8f2c-11.history')).toBeNull()
    expect(projectIdOf('8f2c-11.v1.backup')).toBeNull()
    expect(projectIdOf('8f2c-11.json.crswap')).toBeNull()
  })
})
