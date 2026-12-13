type KeyFile = {
  exists: boolean
  textSync: () => string
  write: (text: string) => unknown
  delete: () => void
}

export const createFileStorage = (fileFor: (name: string) => KeyFile) => ({
  getItem: (key: string) => {
    const file = fileFor(fileName(key))
    return file.exists ? file.textSync() : null
  },
  setItem: async (key: string, value: string) => {
    await fileFor(fileName(key)).write(value)
  },
  removeItem: (key: string) => {
    const file = fileFor(fileName(key))
    if (file.exists) file.delete()
  },
})

export const fileName = (key: string) => `${encodeURIComponent(key)}.json`
