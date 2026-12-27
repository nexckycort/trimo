import { expect, test } from 'bun:test'
import { createLoudnessMeter } from './loudness-meter.ts'

const tone = (
  rate: number,
  seconds: number,
  amplitude: number,
  frequency = 997
) =>
  Float32Array.from(
    { length: rate * seconds },
    (_, i) => amplitude * Math.sin((2 * Math.PI * frequency * i) / rate)
  )

test('a -20 dBFS reference tone measures -23 LUFS mono and -20 LUFS stereo', () => {
  for (const rate of [44100, 48000]) {
    const pcm = tone(rate, 4, 0.1)
    const mono = createLoudnessMeter(1, rate)
    mono.add(pcm.subarray(0, 1001))
    mono.add(pcm.subarray(1001))
    const measured = mono.finish()
    expect(measured.integratedLufs).toBeCloseTo(-23, 1)
    expect(measured.loudnessRangeLu).toBeCloseTo(0, 1)
    expect(measured.truePeakDbtp).toBeCloseTo(-20, 1)
    const stereo = createLoudnessMeter(2, rate)
    stereo.add(
      Float32Array.from({ length: pcm.length * 2 }, (_, i) => pcm[i >> 1] ?? 0)
    )
    expect(stereo.finish().integratedLufs).toBeCloseTo(-20, 1)
  }
})

test('the two-level reference programme has a 10 LU range', () => {
  const rate = 48000
  const meter = createLoudnessMeter(1, rate)
  meter.add(tone(rate, 20, 0.1))
  meter.add(tone(rate, 20, 0.1 * 10 ** (-10 / 20)))
  const measured = meter.finish()
  expect(measured.loudnessRangeLu).toBeCloseTo(10, 1)
  expect(measured.integratedLufs).toBeCloseTo(-25.6, 0)
})

test('true peak captures a quarter-rate sine crest between samples', () => {
  const meter = createLoudnessMeter(1, 48000)
  const pcm = Float32Array.from(
    { length: 4800 },
    (_, i) =>
      0.8 *
      Math.sin((i * Math.PI) / 2 + Math.PI / 4) *
      Math.min(1, i / 30, (4799 - i) / 30)
  )
  meter.add(pcm)
  expect(meter.finish().truePeakDbtp).toBeCloseTo(20 * Math.log10(0.8), 1)
})

test('silence, short programmes and LFE-only signals have no gated loudness', () => {
  const silence = createLoudnessMeter(1, 48000)
  silence.add(new Float32Array(144000))
  expect(silence.finish()).toEqual({
    integratedLufs: null,
    loudnessRangeLu: null,
    truePeakDbtp: null,
  })
  const surround = createLoudnessMeter(6, 48000)
  surround.add(
    Float32Array.from({ length: 144000 }, (_, i) => (i % 6 === 3 ? 0.5 : 0))
  )
  expect(surround.finish().integratedLufs).toBeNull()
  const short = createLoudnessMeter(1, 48000)
  short.add(tone(48000, 0.2, 0.8))
  expect(short.finish()).toMatchObject({
    integratedLufs: null,
    loudnessRangeLu: null,
  })
})

test('the integrated relative gate excludes quiet material', () => {
  const meter = createLoudnessMeter(1, 48000)
  meter.add(tone(48000, 10, 0.1))
  meter.add(tone(48000, 10, 0.001))
  expect(meter.finish().integratedLufs).toBeCloseTo(-23, 0)
})

test('a gap between short blocks prevents a combined loudness window', () => {
  const rate = 48000
  const meter = createLoudnessMeter(1, rate)
  meter.add(tone(rate, 0.25, 0.9), 0)
  meter.add(tone(rate, 0.25, 0.1), 5_000_000)
  expect(meter.finish().integratedLufs).toBeNull()
})

test('filters after a gap start with no energy from earlier samples', () => {
  const meter = createLoudnessMeter(1, 48000)
  const fresh = createLoudnessMeter(1, 48000)
  const quiet = tone(48000, 0.4, 0.01)
  meter.add(tone(48000, 0.25, 0.9), 0)
  meter.add(quiet, 5_000_000)
  fresh.add(quiet)
  expect(meter.finish().integratedLufs).toBe(fresh.finish().integratedLufs)
})

test('momentary loudness uses 400 ms windows every 100 ms and counts frames across gaps', () => {
  const ends: number[] = []
  const meter = createLoudnessMeter(1, 48000, (lufs, endFrame) => {
    expect(lufs).toBeCloseTo(-23, 1)
    ends.push(endFrame)
  })
  const pcm = tone(48000, 0.65, 0.1)
  meter.add(pcm.subarray(0, 1001))
  meter.add(pcm.subarray(1001), 21000)
  meter.add(pcm.subarray(0, 19200), 2_000_000)
  expect(ends).toEqual([19200, 24000, 28800, 50400])
})

test('the absolute gate suppresses silent momentary windows', () => {
  const ends: number[] = []
  const meter = createLoudnessMeter(2, 48000, (_, end) => ends.push(end))
  meter.add(new Float32Array(96000))
  expect(ends).toEqual([])
})
