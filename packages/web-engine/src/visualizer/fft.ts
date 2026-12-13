export const FFT_SIZE = 2048

const hann = Float64Array.from(
  { length: FFT_SIZE },
  (_, index) => 0.5 - 0.5 * Math.cos((2 * Math.PI * index) / (FFT_SIZE - 1))
)
const cosines = Float64Array.from({ length: FFT_SIZE / 2 }, (_, index) =>
  Math.cos((2 * Math.PI * index) / FFT_SIZE)
)
const sines = Float64Array.from(
  { length: FFT_SIZE / 2 },
  (_, index) => -Math.sin((2 * Math.PI * index) / FFT_SIZE)
)
const reversed = Uint16Array.from({ length: FFT_SIZE }, (_, index) => {
  let bits = 0
  for (
    let bit = 1, mirror = FFT_SIZE >> 1;
    bit < FFT_SIZE;
    bit <<= 1, mirror >>= 1
  )
    if (index & bit) bits |= mirror
  return bits
})

export const createSpectrum = () => {
  const real = new Float64Array(FFT_SIZE)
  const imaginary = new Float64Array(FFT_SIZE)
  const magnitudes = new Float32Array(FFT_SIZE / 2)
  return (samples: Float32Array, start: number) => {
    for (let index = 0; index < FFT_SIZE; index++) {
      real[reversed[index]!] = (samples[start + index] ?? 0) * hann[index]!
      imaginary[index] = 0
    }
    for (let size = 2; size <= FFT_SIZE; size <<= 1) {
      const half = size >> 1
      const step = FFT_SIZE / size
      for (let block = 0; block < FFT_SIZE; block += size)
        for (let offset = 0; offset < half; offset++) {
          const cos = cosines[offset * step]!
          const sin = sines[offset * step]!
          const a = block + offset
          const b = a + half
          const re = real[b]! * cos - imaginary[b]! * sin
          const im = real[b]! * sin + imaginary[b]! * cos
          real[b] = real[a]! - re
          imaginary[b] = imaginary[a]! - im
          real[a] = real[a]! + re
          imaginary[a] = imaginary[a]! + im
        }
    }
    for (let bin = 0; bin < magnitudes.length; bin++)
      magnitudes[bin] = (Math.hypot(real[bin]!, imaginary[bin]!) * 4) / FFT_SIZE
    return magnitudes
  }
}
