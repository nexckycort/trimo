export const removeIfPresent = (
  directory: FileSystemDirectoryHandle,
  name: string
) =>
  directory.removeEntry(name).catch((error: unknown) => {
    if (!(error instanceof DOMException && error.name === 'NotFoundError'))
      throw error
  })
