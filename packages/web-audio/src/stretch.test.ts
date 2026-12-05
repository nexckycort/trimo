import { expect, test } from 'bun:test'
import { gainAt } from './mixer.ts'
import type { AudioSpan } from './schedule.ts'
import { BLOCK_FRAMES, createStretch } from './stretch.ts'

const factory = Bun.file(
  new URL('../dist/stretch-factory.mjs', import.meta.url)
)
const rate = 48_000
const toneHz = 440
const length = BLOCK_FRAMES * 48

test.skipIf(!(await factory.exists())).each([0.25, 0.5, 2, 4])(
  '%sx stretch retains pitch and ramps to zero at edited boundaries',
  async (speed) => {
    const stretch = await createStretch(rate)
    const output = new Float32Array(length)
    const span: AudioSpan = {
      uri: 'tone',
      inUs: 0,
      outUs: 1_000_000,
      speed,
      start: 0,
      end: length,
      gain: 1,
      fadeIn: 144,
      fadeOut: 144,
      crossIn: 0,
      crossOut: 0,
    }
    for (let pos = 0; pos < length; pos += BLOCK_FRAMES) {
      const start = stretch.inputStart(Math.round(pos * speed), speed)
      for (let i = 0; i < stretch.inputLeft.length; i++) {
        const sample =
          start + i >= 0
            ? Math.cos(((start + i) / rate) * toneHz * 2 * Math.PI) * 0.5
            : 0
        stretch.inputLeft[i] = stretch.inputRight[i] = sample
      }
      stretch.process(BLOCK_FRAMES, speed)
      for (let i = 0; i < BLOCK_FRAMES; i++) {
        output[pos + i] = (stretch.left[i] ?? 0) * gainAt(span, pos + i)
      }
    }

    let periods = 0
    for (let frame = rate / 4; frame < (3 * rate) / 4; frame++) {
      if ((output[frame - 1] ?? 0) < 0 && (output[frame] ?? 0) >= 0) periods++
    }
    expect(Math.abs(periods * 2 - toneHz)).toBeLessThan(12)
    expect(Math.abs(output[0] ?? 1)).toBe(0)
    expect(Math.abs(output[length - 1] ?? 1)).toBe(0)
    expect(Math.abs(output[1] ?? 1)).toBeLessThan(0.01)
    expect(Math.abs(output[length - 2] ?? 1)).toBeLessThan(0.01)
  }
)
