import { expect, test } from 'bun:test'
import { createLoudnessMeter } from '@trimo/core'

type Segment = {
  kind: 'sine' | 'noise'
  hz: number
  amplitude: number
  seconds: number
}

type Case = {
  name: string
  rate: number
  mono: boolean
  segments: Segment[]
}

const CASES: Case[] = [
  {
    name: 'sine-48k',
    rate: 48_000,
    mono: false,
    segments: [{ kind: 'sine', hz: 1000, amplitude: 0.1, seconds: 5 }],
  },
  {
    name: 'loud-then-quiet-44k',
    rate: 44_100,
    mono: false,
    segments: [
      { kind: 'sine', hz: 440, amplitude: 0.5, seconds: 3 },
      { kind: 'sine', hz: 880, amplitude: 0.001, seconds: 3 },
    ],
  },
  {
    name: 'noise-48k',
    rate: 48_000,
    mono: false,
    segments: [{ kind: 'noise', hz: 0, amplitude: 0.3, seconds: 4 }],
  },
  {
    name: 'mono-sine-48k',
    rate: 48_000,
    mono: true,
    segments: [{ kind: 'sine', hz: 997, amplitude: 0.2, seconds: 4 }],
  },
  {
    name: 'intersample-peak-44k',
    rate: 44_100,
    mono: false,
    segments: [{ kind: 'sine', hz: 10_000, amplitude: 0.95, seconds: 2 }],
  },
  {
    name: 'silence-48k',
    rate: 48_000,
    mono: false,
    segments: [{ kind: 'sine', hz: 440, amplitude: 0, seconds: 2 }],
  },
]

const noise = (segment: Segment, frames: number) => {
  let state = 12345
  return Float32Array.from({ length: frames }, () => {
    state = (Math.imul(state, 1664525) + 1013904223) | 0
    return segment.amplitude * (((state >>> 0) / 4294967296) * 2 - 1)
  })
}

const samplesOf = (testCase: Case) =>
  testCase.segments.flatMap((segment) => {
    const frames = Math.round(segment.seconds * testCase.rate)
    const mono =
      segment.kind === 'noise'
        ? noise(segment, frames)
        : Float32Array.from(
            { length: frames },
            (_, n) =>
              segment.amplitude *
              Math.sin((2 * Math.PI * segment.hz * n) / testCase.rate)
          )
    return [...mono].flatMap((sample) => [sample, sample])
  })

const measure = (testCase: Case) => {
  const momentary: number[] = []
  const meter = createLoudnessMeter(2, testCase.rate, (lufs) =>
    momentary.push(lufs)
  )
  meter.add(Float32Array.from(samplesOf(testCase)))
  const { integratedLufs, truePeakDbtp, loudnessRangeLu } = meter.finish()
  return {
    integratedLufs,
    truePeakDbtp,
    loudnessRangeLu,
    momentaryBlocks: momentary.length,
    maxMomentaryLufs: momentary.length ? Math.max(...momentary) : null,
  }
}

const line = (testCase: Case) => {
  const reading = measure(testCase)
  const segments = testCase.segments
    .map((s) => `${s.kind}:${s.hz}:${s.amplitude}:${s.seconds}`)
    .join(';')
  return [
    'loudness',
    testCase.name,
    testCase.rate,
    testCase.mono ? 1 : 0,
    segments,
    reading.integratedLufs ?? 'null',
    reading.truePeakDbtp ?? 'null',
    reading.loudnessRangeLu ?? 'null',
    reading.momentaryBlocks,
    reading.maxMomentaryLufs ?? 'null',
  ].join('|')
}

const fixture = new URL('./fixtures/loudness-parity.txt', import.meta.url)

test('the loudness fixture the native meters are checked against is current', async () => {
  const expected = `${CASES.map(line).join('\n')}\n`
  if (process.env.UPDATE_FIXTURES) await Bun.write(fixture, expected)
  expect(await Bun.file(fixture).text()).toBe(expected)
})

test('the fixture covers a gated signal, a silent one and an intersample peak', () => {
  const silent = measure(CASES.find((item) => item.name === 'silence-48k')!)
  expect(silent).toEqual({
    integratedLufs: null,
    truePeakDbtp: null,
    loudnessRangeLu: null,
    momentaryBlocks: 0,
    maxMomentaryLufs: null,
  })
  const peaky = CASES.find((item) => item.name === 'intersample-peak-44k')!
  const samplePeak = Math.max(...samplesOf(peaky).map(Math.abs))
  expect(measure(peaky).truePeakDbtp).toBeGreaterThan(
    20 * Math.log10(samplePeak)
  )
})
