export const createLibraryRows = <F extends { name: string }, R extends object>(
  read: (file: F) => Promise<R | null>,
  onError?: (error: unknown, file: F) => R | null
) => {
  const rows = new Map<string, Promise<R | null>>()
  const load = (file: F) => {
    const name = file.name
    const cached = rows.get(name)
    if (cached) return cached
    const forget = () => {
      if (rows.get(name) === pending) rows.delete(name)
    }
    const pending = read(file).then(
      (row) => {
        if (row === null) forget()
        return row
      },
      (error: unknown) => {
        forget()
        if (onError) return onError(error, file)
        throw error
      }
    )
    rows.set(name, pending)
    return pending
  }

  return {
    invalidate: (id: string) => rows.delete(`${id}.json`),
    list: async (files: readonly F[]) => {
      const results = await Promise.all(
        files.filter((file) => file.name.endsWith('.json')).map(load)
      )
      return results.filter((row) => row !== null)
    },
  }
}
