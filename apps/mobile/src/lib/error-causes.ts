const CAUSE = '→ Caused by: '
const THROWN = ' → Thrown at: '

const errorMessage = (error: unknown) =>
  (error instanceof Error ? error.message : String(error)).split(THROWN)[0]!

export const errorSummary = (error: unknown) =>
  errorMessage(error).split(CAUSE)[0]!.trim()

export const rootCause = (error: unknown) =>
  errorMessage(error).split(CAUSE).slice(1).at(-1)?.trim().split('\n')[0] ??
  null

export const causeFingerprint = (area: string, error: unknown) =>
  `${area}:${errorMessage(error)
    .replace(/\{.*?\}/gs, '')
    .replace(/(?:file|content|https?):\/\/\S+/g, '<uri>')
    .replace(/0x[\da-f]+|\d+/gi, '#')
    .split(CAUSE)
    .map((cause) => cause.trim().slice(0, 50))
    .slice(-3)
    .join('|')}`
