import { describe, expect, test } from 'bun:test'
import {
  confirmedOrphans,
  referenceOf,
  unreferencedFiles,
} from './orphan-files'

describe('unreferencedFiles', () => {
  test('keeps files any text mentions by id, whatever the extension', async () => {
    expect(
      await unreferencedFiles(
        [
          'media/a1.mp4',
          'proxies/a1.motion2.json',
          'media/b2.jpg',
          'luts/c3.cube',
        ],
        [async () => '{"id":"a1"}', async () => '{"past":["\\"c3\\""]}']
      )
    ).toEqual(['media/b2.jpg'])
  })

  test('stops reading once every file is accounted for', async () => {
    const reads: string[] = []
    const reader = (text: string) => async () => {
      reads.push(text)
      return text
    }
    await unreferencedFiles(['media/a1.mp4'], [reader('a1'), reader('history')])
    expect(reads).toEqual(['a1'])
  })

  test('fails rather than reporting orphans when a text cannot be read', async () => {
    await expect(
      unreferencedFiles(
        ['media/a1.mp4'],
        [() => Promise.reject(new Error('unreadable'))]
      )
    ).rejects.toThrow('unreadable')
  })
})

test('an interrupted hidden file is matched by its whole name', () => {
  expect(referenceOf('proxies/.a1-tmp.mp4')).toBe('.a1-tmp.mp4')
})

test('gallery media is matched by its whole address', () => {
  const uri = 'content://media/picker/0/provider/media/4.2'
  expect(referenceOf(uri)).toBe(uri)
})

test('only files already orphaned in the previous launch are confirmed', () => {
  expect(confirmedOrphans(['media/a', 'media/b'], 'media/b\nmedia/c')).toEqual([
    'media/b',
  ])
  expect(confirmedOrphans(['media/a'], '')).toEqual([])
})
