export const formatPairing = (port: number, token: string) => `${port}.${token}`

export const parsePairing = (value: string) => {
  const match = /^(\d{4,5})\.([A-Za-z0-9_-]{43})$/.exec(value)
  if (!match) return null
  const port = Number(match[1])
  if (port < 1024 || port > 65535) return null
  return { port, token: match[2]! }
}

export const isAllowedOrigin = (
  origin: string,
  extra: readonly string[] = []
) => {
  if (extra.includes(origin)) return true
  if (
    origin === 'https://trimo-editor.nyv.app' ||
    origin === 'https://trimo-web.pages.dev'
  )
    return true
  if (/^https:\/\/[a-z0-9-]+\.trimo-web\.pages\.dev$/.test(origin)) return true
  return /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin)
}
