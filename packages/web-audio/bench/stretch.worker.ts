import { BLOCK_FRAMES, createStretch } from '../src/stretch.ts'

declare const self: DedicatedWorkerGlobalScope

const rate = 48_000
const seconds = 3

async function measure(speed: number) {
  const stretch = await createStretch(rate)
  let kernelMs = 0
  for (
    let frame = -BLOCK_FRAMES * 8;
    frame < rate * seconds;
    frame += BLOCK_FRAMES
  ) {
    const first = stretch.inputStart(Math.round(frame * speed), speed)
    for (let i = 0; i < stretch.inputLeft.length; i++) {
      stretch.inputLeft[i] =
        Math.sin(((first + i) / rate) * 440 * 2 * Math.PI) / 4
      stretch.inputRight[i] =
        Math.sin(((first + i) / rate) * 330 * 2 * Math.PI) / 4
    }
    const frames = Math.min(BLOCK_FRAMES, rate * seconds - frame)
    const before = performance.now()
    stretch.process(frames, speed)
    if (frame >= 0) kernelMs += performance.now() - before
  }
  return { speed, kernelMsPerOutputSecond: kernelMs / seconds }
}

const results = []
for (const speed of [0.25, 0.5, 2, 4]) {
  // oxlint-disable-next-line eslint/no-await-in-loop -- measure each speed in isolation
  results.push(await measure(speed))
}
self.postMessage(results, [])
