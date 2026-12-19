import { afterEach, describe, expect, test } from 'bun:test'
import {
  attachSource,
  closeSource,
  onSourceTime,
  seekSourceEnd,
  sourceStore,
  toggleSource,
  toggleSourcePlayback,
} from './source-monitor'

Object.assign(globalThis, {
  requestAnimationFrame: () => 1,
  cancelAnimationFrame: () => undefined,
})

const fakeEngine = () => {
  const calls: string[] = []
  const clock = { tick: (_timeUs: number) => {} }
  return {
    calls,
    clock,
    engine: {
      play: () => void calls.push('play'),
      pause: () => void calls.push('pause'),
      seek: (timeUs: number) => calls.push(`seek ${timeUs}`),
      onTime: (listener: (timeUs: number) => void) => {
        clock.tick = listener
        return () => void calls.push('unsubscribe')
      },
    },
  }
}

afterEach(() => void closeSource())

describe('source monitor', () => {
  test('clicking an item opens it and clicking it again closes it', () => {
    toggleSource('a')
    expect(sourceStore.state.assetId).toBe('a')
    toggleSource('b')
    expect(sourceStore.state.assetId).toBe('b')
    toggleSource('b')
    expect(sourceStore.state.assetId).toBeNull()
  })

  test('closing reports whether a source was open', () => {
    expect(closeSource()).toBe(false)
    toggleSource('a')
    expect(closeSource()).toBe(true)
  })

  test('a source starts at its first frame, paused', () => {
    const fake = fakeEngine()
    const times: number[] = []
    toggleSource('a')
    const detach = attachSource(fake.engine, 2_000_000, 30)
    const stop = onSourceTime((timeUs) => times.push(timeUs))
    expect(fake.calls).toEqual(['seek 0'])
    expect(times).toEqual([0])
    expect(sourceStore.state.playing).toBe(false)
    stop()
    detach()
  })

  test('playing follows the engine clock and stops at the end', () => {
    const fake = fakeEngine()
    const times: number[] = []
    toggleSource('a')
    const detach = attachSource(fake.engine, 2_000_000, 30)
    const stop = onSourceTime((timeUs) => times.push(timeUs))
    toggleSourcePlayback()
    expect(sourceStore.state.playing).toBe(true)
    fake.clock.tick(1_000_000)
    fake.clock.tick(2_100_000)
    expect(times).toEqual([0, 1_000_000, 2_000_000])
    expect(sourceStore.state.playing).toBe(false)
    expect(fake.calls).toEqual(['seek 0', 'play', 'pause'])
    stop()
    detach()
  })

  test('a stale clock from before the seek does not end playback', () => {
    const fake = fakeEngine()
    toggleSource('a')
    const detach = attachSource(fake.engine, 2_000_000, 30)
    seekSourceEnd()
    toggleSourcePlayback()
    fake.clock.tick(2_000_000)
    expect(sourceStore.state.playing).toBe(true)
    expect(fake.calls).toEqual(['seek 0', 'seek 2000000', 'seek 0', 'play'])
    detach()
  })

  test('seeking pauses and detaching releases the engine', () => {
    const fake = fakeEngine()
    toggleSource('a')
    const detach = attachSource(fake.engine, 2_000_000, 30)
    toggleSourcePlayback()
    seekSourceEnd()
    expect(sourceStore.state.playing).toBe(false)
    detach()
    toggleSourcePlayback()
    expect(fake.calls).toEqual([
      'seek 0',
      'play',
      'pause',
      'seek 2000000',
      'unsubscribe',
      'pause',
    ])
  })
})
