import { expect, test } from 'bun:test'
import { pcmReader } from './pcm.ts'

const tone = (time: number) => Math.sin(time * 1_000 * 2 * Math.PI) / 2

async function* packets(rate: number, length: number) {
  for (let first = 0; first < rate; first += length) {
    const left = Float32Array.from({ length }, (_, i) =>
      tone((first + i) / rate)
    )
    yield {
      left,
      right: left.map((sample) => -sample),
      timestamp: first / rate,
      rate,
    }
  }
}

test.each([44_100, 48_000])(
  'resamples %s Hz packets to 48 kHz without steps at packet boundaries',
  async (sourceRate) => {
    const rate = 48_000
    const read = pcmReader(packets(sourceRate, 1_024), 100, rate / 2, rate)
    const left = new Float32Array(1_000)
    const right = new Float32Array(1_000)
    const errors = await Array.fromAsync({ length: 12 }, async (_, block) => {
      await read(block * left.length, left, right)
      return left.map((sample, i) => {
        const frame = block * left.length + i
        const expected = frame < 100 ? 0 : tone(frame / rate)
        return Math.max(
          Math.abs(sample - expected),
          Math.abs((right[i] ?? 0) + expected)
        )
      })
    })
    expect(Math.max(...errors.flatMap((block) => [...block]))).toBeLessThan(
      sourceRate === rate ? 1e-6 : 0.005
    )
  }
)
