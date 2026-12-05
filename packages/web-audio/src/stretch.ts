export const BLOCK_FRAMES = 1024

export async function createStretch(rate: number) {
  const { default: createModule } =
    await import('@trimo/web-audio/stretch-factory')
  const wasm = await createModule()
  wasm.presetDefault(2, rate)
  const inputLatency = wasm.inputLatency()
  const outputLatency = wasm.outputLatency()
  const window = inputLatency + outputLatency
  const stride = Math.max(window, BLOCK_FRAMES)
  const ptr = wasm.setBuffers(2, stride)
  const plane = (channel: number, length: number) =>
    new Float32Array(wasm.heap.buffer, ptr + channel * stride * 4, length)

  return {
    inputLeft: plane(0, window),
    inputRight: plane(1, window),
    left: plane(2, BLOCK_FRAMES),
    right: plane(3, BLOCK_FRAMES),
    inputStart(sourceFrame: number, speed: number) {
      return (
        sourceFrame + inputLatency + Math.round(outputLatency * speed) - window
      )
    },
    process(frames: number, speed: number) {
      wasm.seek(window, speed)
      wasm.process(0, frames)
    },
  }
}
