export const pixelChange = (
  before: Uint8ClampedArray,
  after: Uint8ClampedArray
) => {
  let sum = 0
  for (let i = 0; i < before.length; i += 4) {
    sum +=
      Math.abs((before[i] ?? 0) - (after[i] ?? 0)) +
      Math.abs((before[i + 1] ?? 0) - (after[i + 1] ?? 0)) +
      Math.abs((before[i + 2] ?? 0) - (after[i + 2] ?? 0))
  }
  return sum / ((before.length / 4) * 3 * 255)
}
