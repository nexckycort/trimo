export const formatSlotDuration = (durationUs: number) =>
  `${(durationUs / 1_000_000).toFixed(1)}s`
