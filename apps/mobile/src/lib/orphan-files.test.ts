import { describe, expect, test } from 'bun:test'
import {
  belongsToFinishedAsset,
  confirmedOrphans,
  isPlainFileName,
  referenceOf,
  unreferencedFiles,
} from './orphan-files'

const always = async () => true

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
        [async () => '{"id":"a1"}', async () => '{"past":["\\"c3\\""]}'],
        always
      )
    ).toEqual(['media/b2.jpg'])
  })

  test('stops reading once every file is accounted for', async () => {
    const reads: string[] = []
    const reader = (text: string) => async () => {
      reads.push(text)
      return text
    }
    await unreferencedFiles(
      ['media/a1.mp4'],
      [reader('a1'), reader('history')],
      always
    )
    expect(reads).toEqual(['a1'])
  })

  test('fails rather than reporting orphans when a text cannot be read', async () => {
    await expect(
      unreferencedFiles(
        ['media/a1.mp4'],
        [() => Promise.reject(new Error('unreadable'))],
        always
      )
    ).rejects.toThrow('unreadable')
  })

  test('reports nothing when it is interrupted before the last text', async () => {
    const visit = { active: true }
    const leave = async () => {
      visit.active = false
      return ''
    }
    expect(
      await unreferencedFiles(
        ['media/a1.mp4', 'media/b2.jpg'],
        [leave, async () => 'a1'],
        async () => visit.active
      )
    ).toBeNull()
  })
})

test('an interrupted hidden file is matched by its whole name', () => {
  expect(referenceOf('proxies/.a1-tmp.mp4')).toBe('.a1-tmp.mp4')
})

test('gallery media is matched by its whole address', () => {
  const uri = 'content://media/picker/0/provider/media/4.2'
  expect(referenceOf(uri)).toBe(uri)
})

test('a name is plain when a file address does not escape it and it cannot be a folder', () => {
  const plain = ['a1-b2.mp4', '.a1-tmp.mp4', 'a1.motion2.json', 'a1.json.tmp']
  const others = ['my clip.mp4', 'canción.mp4', 'a%20b.mp4', 'a1', 'a#1.mp4']
  expect(plain.filter(isPlainFileName)).toEqual(plain)
  expect(others.filter(isPlainFileName)).toEqual([])
})

test('only files already orphaned in the previous launch are confirmed', () => {
  expect(confirmedOrphans(['media/a', 'media/b'], 'media/b\nmedia/c')).toEqual([
    'media/b',
  ])
  expect(confirmedOrphans(['media/a'], '')).toEqual([])
})

test('media cleanup leaves in-flight proxy files to the encoder', () => {
  expect(belongsToFinishedAsset('abc.tmp.mp4', 'abc')).toBe(false)
  expect(belongsToFinishedAsset('abc.mp4', 'abc')).toBe(true)
  expect(belongsToFinishedAsset('abcd.mp4', 'abc')).toBe(false)
})
