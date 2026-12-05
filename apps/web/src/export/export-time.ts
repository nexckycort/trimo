export const remainingSeconds = (elapsedSeconds: number, fraction: number) =>
  fraction > 0
    ? Math.max(0, Math.ceil(elapsedSeconds * (1 / fraction - 1)))
    : null
