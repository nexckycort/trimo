import { describe, expect, test } from 'bun:test'
import {
  afterGain,
  dbToGain,
  loudnessGainDb,
  loudnessPlan,
  TRUE_PEAK_CEILING_DBTP,
} from './loudness.ts'

describe('loudnessPlan', () => {
  test('maps each preset to its integrated target and a shared ceiling', () => {
    expect(loudnessPlan('off')).toBeNull()
    expect(loudnessPlan('streaming')).toEqual({
      targetLufs: -14,
      ceilingDbtp: TRUE_PEAK_CEILING_DBTP,
    })
    expect(loudnessPlan('podcast')?.targetLufs).toBe(-16)
    expect(loudnessPlan('broadcast')?.targetLufs).toBe(-23)
  })
})

describe('loudnessGainDb', () => {
  const streaming = loudnessPlan('streaming')!

  test('boosts a quiet mix up to the target', () => {
    const gain = loudnessGainDb(
      { integratedLufs: -24, truePeakDbtp: -15 },
      streaming
    )
    expect(gain).toBe(10)
  })

  test('attenuates a loud mix down to the target', () => {
    expect(
      loudnessGainDb({ integratedLufs: -8, truePeakDbtp: -0.5 }, streaming)
    ).toBe(-6)
  })

  test('never lifts the true peak above the ceiling', () => {
    const measured = { integratedLufs: -24, truePeakDbtp: -4 }
    const gain = loudnessGainDb(measured, streaming)
    expect(gain).toBe(3)
    expect(afterGain(measured, gain).truePeakDbtp).toBe(-1)
    expect(afterGain(measured, gain).integratedLufs).toBe(-21)
  })

  test('leaves silence untouched', () => {
    expect(
      loudnessGainDb({ integratedLufs: null, truePeakDbtp: null }, streaming)
    ).toBe(0)
    expect(afterGain({ integratedLufs: null, truePeakDbtp: null }, 6)).toEqual({
      integratedLufs: null,
      truePeakDbtp: null,
    })
  })

  test('without a peak reading the gain follows the loudness alone', () => {
    expect(
      loudnessGainDb({ integratedLufs: -20, truePeakDbtp: null }, streaming)
    ).toBe(6)
  })
})

test('dbToGain converts decibels to a linear factor', () => {
  expect(dbToGain(0)).toBe(1)
  expect(dbToGain(-6.0206)).toBeCloseTo(0.5, 4)
  expect(dbToGain(20)).toBeCloseTo(10, 6)
})
