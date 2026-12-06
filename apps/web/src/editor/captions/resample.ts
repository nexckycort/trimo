export const WHISPER_RATE = 16_000

export const createMonoResampler = (fromRate: number, toRate: number) => {
  const span = fromRate / toRate
  const state = { sum: 0, filled: 0 }
  const chunks: Float32Array[] = []
  return {
    push: (channels: readonly Float32Array[], frames: number) => {
      const out = new Float32Array(
        Math.ceil((frames + state.filled) / span) + 1
      )
      let written = 0
      for (let frame = 0; frame < frames; frame++) {
        let value = 0
        for (const channel of channels) value += channel[frame]!
        value /= channels.length
        let left = 1
        while (left > 0) {
          const take = Math.min(span - state.filled, left)
          state.sum += value * take
          state.filled += take
          left -= take
          if (state.filled < span - 1e-9) continue
          out[written++] = state.sum / span
          state.sum = 0
          state.filled = 0
        }
      }
      chunks.push(out.subarray(0, written))
    },
    silence: (frames: number) => {
      const total = frames + state.filled
      const written = Math.floor((total + 1e-9) / span)
      state.filled = Math.max(0, total - written * span)
      if (written === 0) return
      const out = new Float32Array(written)
      out[0] = state.sum / span
      state.sum = 0
      chunks.push(out)
    },
    finish: () => {
      const total = chunks.reduce((sum, chunk) => sum + chunk.length, 0)
      const audio = new Float32Array(total)
      chunks.reduce((offset, chunk) => {
        audio.set(chunk, offset)
        return offset + chunk.length
      }, 0)
      return audio
    },
  }
}

export const alignSample = (
  sample: { timestampS: number; frames: number; rate: number },
  cursorS: number,
  endS: number
) => {
  const gapFrames = Math.round((sample.timestampS - cursorS) * sample.rate)
  const skip = Math.max(0, -gapFrames)
  const room = Math.max(0, Math.round((endS - cursorS) * sample.rate))
  const silence = Math.min(room, Math.max(0, gapFrames))
  const take = Math.max(0, Math.min(sample.frames - skip, room - silence))
  return {
    silence,
    skip,
    take,
    nextCursorS: cursorS + (silence + take) / sample.rate,
  }
}
