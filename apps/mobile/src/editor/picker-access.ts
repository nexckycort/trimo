const picker = 'content://media/picker/'

export const failedPickerUri = (
  message: string,
  sources: readonly string[]
) => {
  const uri = message.split('File not found for uri: ')[1]?.trim()
  return uri?.startsWith(picker) && sources.includes(uri) ? uri : undefined
}

export class MissingPickerSource extends Error {
  constructor(readonly uri: string) {
    super('Picker source is unavailable')
  }
}

export const withPickerAccess = async <T>(
  uri: string,
  check: (uris: string[]) => Promise<readonly string[]>,
  build: () => Promise<T>
) => {
  if (!uri.startsWith(picker) && !uri.startsWith('ph://')) return build()
  const missing = async () =>
    (await check([uri]).catch((): string[] => [])).includes(uri)
  if (await missing()) throw new MissingPickerSource(uri)
  try {
    return await build()
  } catch (error) {
    if (await missing()) throw new MissingPickerSource(uri)
    throw error
  }
}

const listeners = new Set<(uri: string) => void>()
export const observeMissingPicker = (notify: (uri: string) => void) => {
  listeners.add(notify)
  return () => listeners.delete(notify)
}

export const notifyMissingPicker = (error: unknown) => {
  if (!(error instanceof MissingPickerSource)) return false
  for (const notify of listeners) notify(error.uri)
  return true
}
