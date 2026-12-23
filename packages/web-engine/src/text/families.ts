import { SYSTEM_FONT } from '@trimo/core'

export const SYSTEM_FAMILY = 'TrimoSystem'
export const FALLBACK_FAMILY = 'sans-serif'

export const familyName = (id: string) =>
  id === SYSTEM_FONT ? SYSTEM_FAMILY : id

export const createFontResolver = (
  loaded: ReadonlySet<string>,
  isPending: (id: string) => boolean = () => false
) => {
  const missing = new Set<string>()
  const fallback = () => {
    if (loaded.has(SYSTEM_FONT)) return `"${SYSTEM_FAMILY}"`
    if (!isPending(SYSTEM_FONT)) missing.add(SYSTEM_FONT)
    return FALLBACK_FAMILY
  }
  return {
    missing,
    familyOf: (id: string) => {
      if (id !== SYSTEM_FONT && loaded.has(id)) return `"${familyName(id)}"`
      if (id !== SYSTEM_FONT && !isPending(id)) missing.add(id)
      return fallback()
    },
  }
}
