export const formatMicroseconds = (value: number) => {
  'worklet'
  return `${(value / 1_000_000).toFixed(2)} s`
}
