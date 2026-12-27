import {
  type ArchiveEntry,
  archiveExtension,
  type ImportedArchive,
} from './project-archive.ts'

export const SAMPLE_BYTES = 16 * 1024
export const MEDIA_CHECKS_AT_ONCE = 6

export const sampleRanges = (bytes: number) =>
  bytes <= 3 * SAMPLE_BYTES
    ? [{ start: 0, end: bytes }]
    : [0, Math.floor((bytes - SAMPLE_BYTES) / 2), bytes - SAMPLE_BYTES].map(
        (start) => ({ start, end: start + SAMPLE_BYTES })
      )

export const contentTag = (bytes: number, samplesDigest: ArrayBuffer) =>
  `${bytes}-${Array.from(new Uint8Array(samplesDigest, 0, 8), (byte) =>
    byte.toString(16).padStart(2, '0')
  ).join('')}`

export type MediaTags = {
  incoming: (path: string) => Promise<string | null>
  stored: (uri: string) => Promise<string | null>
}

export const locateMedia = async (entry: ArchiveEntry, tags: MediaTags) => {
  const plain = await tags.stored(entry.uri)
  if (plain === null) return { uri: entry.uri, missing: true }
  const incoming = await tags.incoming(entry.path)
  if (incoming === null) return null
  if (plain === incoming) return { uri: entry.uri, missing: false }
  const extension = archiveExtension(entry.uri)
  const uri = `${entry.uri.slice(0, entry.uri.length - extension.length)}-${incoming}${extension}`
  return { uri, missing: (await tags.stored(uri)) !== incoming }
}

export const planArchiveMedia = async (
  imported: Extract<ImportedArchive, { _tag: 'Ok' }>,
  tags: MediaTags
) => {
  const located = await mapLimited(
    imported.media,
    MEDIA_CHECKS_AT_ONCE,
    async (entry) => {
      const found = await locateMedia(entry, tags)
      if (!found) throw new Error(`Cannot identify ${entry.path}`)
      return { ...found, path: entry.path, plain: entry.uri }
    }
  )
  const media = located.map((entry) => ({ path: entry.path, uri: entry.uri }))
  const renamed = new Map(
    located.flatMap((entry) =>
      entry.uri === entry.plain ? [] : [[entry.plain, entry.uri] as const]
    )
  )
  const project = imported.project
  return {
    project:
      renamed.size === 0
        ? project
        : {
            ...project,
            assets: renameUris(project.assets, renamed),
            ...(project.luts && { luts: renameUris(project.luts, renamed) }),
            ...(project.fonts && {
              fonts: renameUris(project.fonts, renamed),
            }),
          },
    media,
    missing: media.filter((_, index) => located[index]?.missing),
  }
}

export const mapLimited = async <Item, Result>(
  items: readonly Item[],
  limit: number,
  run: (item: Item) => Promise<Result>
): Promise<Result[]> => {
  const results: Result[] = []
  const queue = items.entries()
  const work = async (): Promise<void> => {
    const next = queue.next()
    if (next.done) return
    const [index, item] = next.value
    results[index] = await run(item)
    return work()
  }
  await Promise.all(Array.from({ length: limit }, work))
  return results
}

const renameUris = <Item extends { uri: string }>(
  items: Readonly<Record<string, Item>>,
  renamed: ReadonlyMap<string, string>
) =>
  Object.fromEntries(
    Object.entries(items).map(([id, item]) => [
      id,
      { ...item, uri: renamed.get(item.uri) ?? item.uri },
    ])
  )
