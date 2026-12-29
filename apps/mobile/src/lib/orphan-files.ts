import { isGalleryUri, type KeepGoing, unreferenced } from '@trimo/core'

export const unreferencedFiles = async (
  names: readonly string[],
  readers: readonly (() => Promise<string>)[],
  keepGoing: KeepGoing
) => {
  const refs = names.map(referenceOf)
  const orphaned = await unreferenced(refs, readers, keepGoing)
  return orphaned && names.filter((_, index) => orphaned.has(refs[index]!))
}

export const referenceOf = (path: string) => {
  if (isGalleryUri(path)) return path
  const name = path.slice(path.lastIndexOf('/') + 1)
  return name.startsWith('.') ? name : (name.split('.')[0] ?? name)
}

export const isPlainFileName = (name: string) =>
  /^[\w~-]*(\.[\w~-]+)+$/.test(name)

export const confirmedOrphans = (
  orphans: readonly string[],
  seenLastLaunch: string
) => {
  const seen = new Set(seenLastLaunch.split('\n'))
  return orphans.filter((name) => seen.has(name))
}

export const belongsToFinishedAsset = (name: string, id: string) =>
  name.startsWith(`${id}.`) && !name.endsWith('.tmp.mp4')
