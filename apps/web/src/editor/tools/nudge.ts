export const nudgedValue = ({
  value,
  offset,
  nudge,
  min,
  max,
}: {
  value: number
  offset: number
  nudge: number
  min: number
  max: number
}) => {
  if (offset === 0) return value
  const next = Math.round((value + Math.sign(offset) * nudge) / nudge) * nudge
  return Math.min(max, Math.max(min, Number(next.toFixed(6))))
}
