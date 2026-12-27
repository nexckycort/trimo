import { describe, expect, test } from 'bun:test'
import { lastUses, unreferenced } from './reference-search.ts'
import { pickOne, seeded } from './text-block.test-support.ts'

const always = async () => true

const reader = (text: string) => async () => text

const searchEveryText = (refs: readonly string[], texts: readonly string[]) =>
  new Set(refs.filter((ref) => !texts.some((text) => text.includes(ref))))

const latestUse = (
  ref: string,
  projects: readonly { text: string; usedAt: number }[]
) =>
  Math.max(
    0,
    ...projects
      .filter((project) => project.text.includes(ref))
      .map((project) => project.usedAt)
  )

const PICKER = 'content://media/picker/0/com.android.providers/media/'
const DIGITS = '0123456789abcdef'.split('')

const randomUuid = (random: () => number) =>
  'xxxxxxxx-xxxx-4xxx-axxx-xxxxxxxxxxxx'.replace(/x/g, () =>
    pickOne(DIGITS, random)
  )

const NAMES = [
  (uuid: string) => uuid,
  (uuid: string) => uuid.toUpperCase(),
  (uuid: string) => `brand-${uuid}`,
  (uuid: string) => `${uuid}-0-2500000`,
  (uuid: string) => `.${uuid}-tmp.mp4`,
  (uuid: string) => `${uuid}-${uuid}`,
  (uuid: string) => `ph://${uuid.toUpperCase()}/L0/001`,
  (uuid: string) => `content://com.example/${uuid}`,
  (uuid: string) => PICKER + parseInt(uuid.slice(0, 2), 16),
  (uuid: string) => `${PICKER}1${parseInt(uuid.slice(0, 1), 16)}.2`,
  (uuid: string) => uuid.replaceAll('-', '').repeat(2),
  (uuid: string) => `imported-${uuid.slice(0, 8)}`,
  (uuid: string) => uuid.slice(0, 13),
  (uuid: string) => `canción ${uuid.slice(0, 2)}`,
  (uuid: string) => `my%20clip%2F${uuid.slice(0, 2)}`,
  (uuid: string) => `the "${uuid.slice(0, 2)}" \\ take`,
  (uuid: string) => uuid.slice(0, 1),
  () => PICKER,
  () => '',
]

const MENTIONS = [
  (ref: string) => ref,
  (ref: string) => JSON.stringify({ id: ref }),
  (ref: string) => JSON.stringify({ past: [JSON.stringify({ id: ref })] }),
  (ref: string) => encodeURIComponent(ref),
  (ref: string) => `file:///data/media/${ref}.mp4`,
  (ref: string) => `a0${ref}9f-1234-1234`,
  (ref: string) => `1234-1234-${ref}`,
  (ref: string) => ref.slice(0, -1),
  (ref: string) => ref.slice(1),
  (ref: string) => ref.toLowerCase(),
  (ref: string) => ref.toUpperCase(),
  (ref: string) => `${ref.slice(0, 20)}"${ref.slice(20)}`,
  () => '-'.repeat(700),
  () => '{"version":99,"assets":{',
  () => '',
]

const library = (seed: number) => {
  const random = seeded(seed)
  const list = <T>(max: number, item: () => T) =>
    Array.from({ length: Math.floor(random() * max) }, item)
  const uuids = [randomUuid(random), ...list(6, () => randomUuid(random))]
  const name = () => pickOne(NAMES, random)(pickOne(uuids, random))
  return {
    refs: list(25, name),
    projects: list(8, () => ({
      text: list(9, () => pickOne(MENTIONS, random)(name())).join(
        pickOne(['', ',', '-', '"'], random)
      ),
      usedAt: Math.floor(random() * 4),
    })),
    stopAfter: Math.floor(random() * 40),
  }
}

const LIBRARIES = Array.from({ length: 3000 }, (_, seed) => library(seed))

describe('unreferenced', () => {
  test('finds what searching every text for every name finds', async () => {
    const found = await Promise.all(
      LIBRARIES.map(({ refs, projects }) =>
        unreferenced(
          refs,
          projects.map((project) => reader(project.text)),
          always
        )
      )
    )
    LIBRARIES.forEach(({ refs, projects }, index) =>
      expect(found.at(index)).toEqual(
        searchEveryText(
          refs,
          projects.map((project) => project.text)
        )
      )
    )
  })

  test('says everything or nothing when it can be interrupted', async () => {
    const found = await Promise.all(
      LIBRARIES.map(async ({ refs, projects, stopAfter }) => {
        const asked = { times: 0, stopped: false }
        const orphaned = await unreferenced(
          refs,
          projects.map((project) => reader(project.text)),
          async () => {
            asked.times += 1
            asked.stopped = asked.times > stopAfter
            return !asked.stopped
          }
        )
        return { orphaned, stopped: asked.stopped }
      })
    )
    LIBRARIES.forEach(({ refs, projects }, index) =>
      expect(found.at(index)!.orphaned).toEqual(
        found.at(index)!.stopped
          ? null
          : searchEveryText(
              refs,
              projects.map((project) => project.text)
            )
      )
    )
    expect(found.some(({ stopped }) => stopped)).toBe(true)
    expect(found.some(({ stopped }) => !stopped)).toBe(true)
  })

  test('fails when a text it still needs cannot be read', async () => {
    await expect(
      unreferenced(
        ['a1', 'b2'],
        [reader('a1'), () => Promise.reject(new Error('unreadable'))],
        always
      )
    ).rejects.toThrow('unreadable')
  })

  test('reads one text at a time and each only once', async () => {
    const reads: string[] = []
    const open = { now: 0, most: 0 }
    const slowReader = (text: string) => async () => {
      reads.push(text)
      open.now += 1
      open.most = Math.max(open.most, open.now)
      await Promise.resolve()
      open.now -= 1
      return text
    }
    await unreferenced(
      ['x', `${PICKER}7`, randomUuid(seeded(1))],
      ['a', 'b', 'c'].map(slowReader),
      always
    )
    expect(reads).toEqual(['a', 'b', 'c'])
    expect(open.most).toBe(1)
  })
})

describe('lastUses', () => {
  test('finds the latest project that mentions each name', async () => {
    const found = await Promise.all(
      LIBRARIES.map(({ refs, projects }) =>
        lastUses(
          refs,
          projects.map(({ text, usedAt }) => ({ read: reader(text), usedAt })),
          always
        )
      )
    )
    LIBRARIES.forEach(({ refs, projects }, index) =>
      expect(refs.map((ref) => found.at(index)!.get(ref) ?? 0)).toEqual(
        refs.map((ref) => latestUse(ref, projects))
      )
    )
  })

  test('fails when any project cannot be read, even an older one', async () => {
    await expect(
      lastUses(
        ['a1'],
        [
          { read: () => Promise.reject(new Error('unreadable')), usedAt: 1 },
          { read: reader('a1'), usedAt: 2 },
        ],
        always
      )
    ).rejects.toThrow('unreadable')
  })

  test('says nothing when it is interrupted', async () => {
    expect(
      await lastUses(
        ['a1'],
        [{ read: reader('a1'), usedAt: 1 }],
        async () => false
      )
    ).toBeNull()
  })
})
