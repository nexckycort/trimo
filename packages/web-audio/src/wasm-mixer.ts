import { gainAt, type Mixer } from './mixer.ts'

type MixerExports = WebAssembly.Exports & {
  memory: WebAssembly.Memory
  buffers(): number
  reset(frames: number): void
  add(offset: number, frames: number): void
  limit(frames: number): void
}

const isMixer = (wasm: WebAssembly.Exports): wasm is MixerExports =>
  wasm.memory instanceof WebAssembly.Memory &&
  typeof wasm.buffers === 'function' &&
  typeof wasm.reset === 'function' &&
  typeof wasm.add === 'function' &&
  typeof wasm.limit === 'function'

export const MAX_FRAMES = 128

export function wasmMixer(module: WebAssembly.Module): Mixer {
  const wasm = new WebAssembly.Instance(module).exports
  if (!isMixer(wasm)) throw new TypeError('Invalid audio mixer wasm exports')
  const base = wasm.buffers()
  const view = (channel: number) =>
    new Float32Array(
      wasm.memory.buffer,
      base + channel * MAX_FRAMES * 4,
      MAX_FRAMES
    )
  const left = view(0)
  const right = view(1)
  const gains = view(2)
  const sumLeft = view(3)
  const sumRight = view(4)

  return {
    reset(frames) {
      wasm.reset(frames)
    },
    add(ring, span, first, last, offset) {
      for (let frame = first; frame < last; frame++) {
        const i = frame - first
        left[i] = ring.left[frame & ring.mask] ?? 0
        right[i] = ring.right[frame & ring.mask] ?? 0
        gains[i] = gainAt(span, frame)
      }
      wasm.add(first - offset, last - first)
    },
    output(outLeft, outRight) {
      wasm.limit(outLeft.length)
      for (let i = 0; i < outLeft.length; i++) {
        outLeft[i] = sumLeft[i] ?? 0
        outRight[i] = sumRight[i] ?? 0
      }
    },
  }
}
