import { isGalleryUri } from '@trimo/core'

export const unreferencedFiles = async (
  names: readonly string[],
  readers: readonly (() => Promise<string>)[]
): Promise<readonly string[]> => {
  const [read, ...rest] = readers
  if (!read || names.length === 0) return names
  const text = await read()
  return unreferencedFiles(
    names.filter((name) => !text.includes(referenceOf(name))),
    rest
  )
}

export const referenceOf = (path: string) => {
  if (isGalleryUri(path)) return path
  const name = path.slice(path.lastIndexOf('/') + 1)
  return name.startsWith('.') ? name : (name.split('.')[0] ?? name)
}

export const confirmedOrphans = (
  orphans: readonly string[],
  seenLastLaunch: string
) => {
  const seen = new Set(seenLastLaunch.split('\n'))
  return orphans.filter((name) => seen.has(name))
}
