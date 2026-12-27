export const downloadBlob = (file: Blob, name: string) => {
  const url = URL.createObjectURL(file)
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

export const pick = <T>(open: () => Promise<T>) =>
  open().catch((error: unknown) => {
    if (error instanceof DOMException && error.name === 'AbortError')
      return null
    throw error
  })
