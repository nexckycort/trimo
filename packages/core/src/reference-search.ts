import { readAhead } from './read-ahead.ts'

export type KeepGoing = () => Promise<boolean>

type ReadText = () => Promise<string>

export const unreferenced = async (
  refs: Iterable<string>,
  readers: readonly ReadText[],
  keepGoing: KeepGoing
): Promise<ReadonlySet<string> | null> => {
  const left = new Set(refs)
  const search = createSearch(left, (ref) => left.delete(ref))
  for (const read of readers) {
    if (left.size === 0) return left
    // oxlint-disable-next-line eslint/no-await-in-loop, react-doctor/async-await-in-loop -- one text in memory at a time
    if (!(await searchText(read, search, keepGoing))) return null
  }
  return left
}

export const lastUses = async (
  refs: Iterable<string>,
  projects: readonly { read: ReadText; usedAt: number }[],
  keepGoing: KeepGoing
): Promise<ReadonlyMap<string, number> | null> => {
  const uses = new Map<string, number>()
  const latest = { usedAt: 0 }
  const search = createSearch(refs, (ref) => uses.set(ref, latest.usedAt))
  const newestFirst = [...projects].sort((a, b) => b.usedAt - a.usedAt)
  const readers = readAhead(newestFirst.map((project) => project.read))
  for (const [index, read] of readers.entries()) {
    latest.usedAt = newestFirst[index]!.usedAt
    // oxlint-disable-next-line eslint/no-await-in-loop, react-doctor/async-await-in-loop -- one text in memory at a time
    if (!(await searchText(read, search, keepGoing))) return null
  }
  return uses
}

const searchText = async (
  read: ReadText,
  search: ReturnType<typeof createSearch>,
  keepGoing: KeepGoing
) => {
  if (!(await keepGoing())) return false
  const steps = search(await read())
  while (!steps.next().done)
    // oxlint-disable-next-line eslint/no-await-in-loop, react-doctor/async-await-in-loop -- each step may give the thread back
    if (!(await keepGoing())) return false
  return keepGoing()
}

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i
const UUID_LENGTH = 36
const GALLERY = 'content://'
const DASH = '-'.charCodeAt(0)
const DASHES_PER_STEP = 256

const createSearch = (
  refs: Iterable<string>,
  onFound: (ref: string) => void
) => {
  const byUuid = new Map<string, { ref: string; offset: number }[]>()
  const gallery = new Set<string>()
  const others = new Set<string>()
  new Set(refs).forEach((ref) => {
    const offset = ref.search(UUID)
    if (offset === -1) {
      const plain = ref.startsWith(GALLERY) ? gallery : others
      plain.add(ref)
      return
    }
    const uuid = ref.slice(offset, offset + UUID_LENGTH)
    byUuid.set(uuid, [...(byUuid.get(uuid) ?? []), { ref, offset }])
  })

  const findUuid = (text: string, start: number) => {
    const uuid = text.slice(start, start + UUID_LENGTH)
    const wanted = byUuid.get(uuid)
    if (!wanted) return
    const left = wanted.filter(
      ({ ref, offset }) => !text.startsWith(ref, start - offset)
    )
    if (left.length === wanted.length) return
    if (left.length === 0) byUuid.delete(uuid)
    if (left.length > 0) byUuid.set(uuid, left)
    wanted
      .filter((entry) => !left.includes(entry))
      .forEach(({ ref }) => onFound(ref))
  }

  return function* (text: string) {
    let dashes = 0
    let at = text.indexOf('-', 8)
    while (at !== -1 && byUuid.size > 0) {
      if (hasUuidDashes(text, at)) findUuid(text, at - 8)
      at = text.indexOf('-', at + 1)
      dashes += 1
      if (dashes % DASHES_PER_STEP === 0) yield
    }
    const lengths = new Set([...gallery].map((uri) => uri.length))
    at = text.indexOf(GALLERY)
    while (at !== -1 && gallery.size > 0) {
      for (const length of lengths) {
        const uri = text.slice(at, at + length)
        if (gallery.delete(uri)) onFound(uri)
      }
      at = text.indexOf(GALLERY, at + 1)
      yield
    }
    for (const ref of others) {
      if (text.includes(ref)) {
        others.delete(ref)
        onFound(ref)
      }
      yield
    }
  }
}

const hasUuidDashes = (text: string, at: number) =>
  text.charCodeAt(at + 5) === DASH &&
  text.charCodeAt(at + 10) === DASH &&
  text.charCodeAt(at + 15) === DASH
