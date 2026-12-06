export type ShuttleKey = 'j' | 'k' | 'l'

const MAX_RATE = 8

export const nextShuttleRate = (rate: number, key: ShuttleKey) => {
  if (key === 'k') return 0
  if (key === 'l') return rate <= 0 ? 1 : Math.min(rate * 2, MAX_RATE)
  return rate >= 0 ? -1 : Math.max(rate * 2, -MAX_RATE)
}
