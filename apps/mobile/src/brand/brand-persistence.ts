import { type BrandLibrary, unusedMediaFiles } from '@trimo/core'

export const createBrandWriter = (
  current: () => BrandLibrary,
  write: (library: BrandLibrary) => Promise<void>,
  publish: (library: BrandLibrary) => void,
  remove: (name: string) => void,
  failed: (error: unknown) => void
) => {
  let pending = Promise.resolve()
  return (change: (library: BrandLibrary) => BrandLibrary) => {
    const save = pending
      .then(async () => {
        const before = current()
        const next = change(before)
        if (next === before) return false
        await write(next)
        publish(next)
        unusedMediaFiles(before, next).forEach(remove)
        return true
      })
      .catch((error: unknown) => {
        failed(error)
        return false
      })
    pending = save.then(() => undefined)
    return save
  }
}
