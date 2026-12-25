export const RATE = 44_100

export type Bus = { left: Float32Array; right: Float32Array }

export const createBus = (seconds: number): Bus => ({
  left: new Float32Array(Math.ceil(seconds * RATE)),
  right: new Float32Array(Math.ceil(seconds * RATE)),
})

export const frequency = (note: number) => 440 * 2 ** ((note - 69) / 12)

export const createNoise = (seed: number) => {
  const state = { value: seed }
  return () => {
    state.value = (Math.imul(state.value, 1_664_525) + 1_013_904_223) | 0
    return state.value / 2 ** 31
  }
}

type Voice = (time: number, progress: number) => number

export const play = (
  bus: Bus,
  startS: number,
  lengthS: number,
  gain: number,
  pan: number,
  voice: Voice
) => {
  const first = Math.round(startS * RATE)
  const count = Math.min(
    Math.round(lengthS * RATE),
    bus.left.length - first
  )
  const angle = ((pan + 1) * Math.PI) / 4
  const leftGain = gain * Math.cos(angle)
  const rightGain = gain * Math.sin(angle)
  for (let index = 0; index < count; index++) {
    const release = Math.min(1, (count - index) / 200)
    const sample = voice(index / RATE, index / count) * release
    bus.left[first + index]! += sample * leftGain
    bus.right[first + index]! += sample * rightGain
  }
}

export const createFilter = () => {
  const state = { low: 0, band: 0 }
  return (input: number, cutoff: number, damping: number) => {
    const f = 2 * Math.sin((Math.PI * Math.min(cutoff, RATE / 7)) / RATE)
    state.low += f * state.band
    const high = input - state.low - damping * state.band
    state.band += f * high
    return { low: state.low, band: state.band, high }
  }
}

export const saw = (phase: number) => 2 * (phase - Math.floor(phase + 0.5))

export const mix = (target: Bus, source: Bus, gain: number) => {
  for (let index = 0; index < target.left.length; index++) {
    target.left[index]! += source.left[index]! * gain
    target.right[index]! += source.right[index]! * gain
  }
}

export const duck = (bus: Bus, hitsS: readonly number[], depth: number) =>
  hitsS.forEach((hitS) => {
    const first = Math.round(hitS * RATE)
    const count = Math.min(
      Math.round(0.34 * RATE),
      bus.left.length - first
    )
    for (let index = 0; index < count; index++) {
      const gain = 1 - depth * (1 - index / count) ** 2
      bus.left[first + index]! *= gain
      bus.right[first + index]! *= gain
    }
  })

export const echo = (bus: Bus, delayS: number, feedback: number) => {
  const delay = Math.round(delayS * RATE)
  for (let index = delay; index < bus.left.length; index++) {
    bus.left[index]! += bus.right[index - delay]! * feedback
    bus.right[index]! += bus.left[index - delay]! * feedback
  }
}

export const reverb = (bus: Bus): Bus => ({
  left: hall(bus.left, 0),
  right: hall(bus.right, 23),
})

const hall = (input: Float32Array, spread: number) => {
  const output = new Float32Array(input.length)
  ;[1557, 1617, 1491, 1422, 1277, 1356].forEach((size) => {
    const buffer = new Float32Array(size + spread)
    const state = { at: 0, damped: 0 }
    for (let index = 0; index < input.length; index++) {
      const delayed = buffer[state.at]!
      state.damped = delayed * 0.7 + state.damped * 0.3
      buffer[state.at] = input[index]! + state.damped * 0.86
      state.at = (state.at + 1) % buffer.length
      output[index]! += delayed / 6
    }
  })
  ;[225, 556, 441].forEach((size) => {
    const buffer = new Float32Array(size + spread)
    const state = { at: 0 }
    for (let index = 0; index < output.length; index++) {
      const delayed = buffer[state.at]!
      const sample = output[index]!
      buffer[state.at] = sample + delayed * 0.5
      output[index] = delayed - sample
      state.at = (state.at + 1) % buffer.length
    }
  })
  return output
}

export const master = (bus: Bus, drive: number, fadeS: number) => {
  const total = bus.left.length
  const fade = fadeS * RATE
  ;[bus.left, bus.right].forEach((channel) => {
    for (let index = 0; index < total; index++)
      channel[index] =
        Math.tanh(channel[index]! * drive) *
        0.8 *
        Math.min(1, (total - index) / fade)
  })
}

export const toWav = (bus: Bus) => {
  const view = new DataView(new ArrayBuffer(44 + bus.left.length * 4))
  const text = (at: number, value: string) =>
    [...value].forEach((char, index) =>
      view.setUint8(at + index, char.charCodeAt(0))
    )
  text(0, 'RIFF')
  view.setUint32(4, view.byteLength - 8, true)
  text(8, 'WAVEfmt ')
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true)
  view.setUint16(22, 2, true)
  view.setUint32(24, RATE, true)
  view.setUint32(28, RATE * 4, true)
  view.setUint16(32, 4, true)
  view.setUint16(34, 16, true)
  text(36, 'data')
  view.setUint32(40, view.byteLength - 44, true)
  for (let index = 0; index < bus.left.length; index++) {
    view.setInt16(44 + index * 4, bus.left[index]! * 32_767, true)
    view.setInt16(46 + index * 4, bus.right[index]! * 32_767, true)
  }
  return view.buffer
}
