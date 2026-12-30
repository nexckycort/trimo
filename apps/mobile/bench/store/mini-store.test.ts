import { expect, test } from 'bun:test'
import { create } from 'zustand'
import { createStore, type StateCreator } from 'zustand/vanilla'
import { LOADS, type MakeStore } from './loads.ts'
import { createMini, createMiniStore } from './mini-store.ts'
import { mountSelector } from './mount.ts'

type Counter = { count: number; label: string; bump: () => void }

const counter: StateCreator<Counter> = (set, get) => ({
  count: 0,
  label: 'idle',
  bump: () => set({ count: get().count + 1 }),
})

const both = <R>(scenario: (make: MakeStore) => R) => ({
  zustand: scenario(createStore),
  mini: scenario(createMiniStore),
})

const expectSame = <R>(scenario: (make: MakeStore) => R) => {
  const result = both(scenario)
  expect(result.mini).toEqual(result.zustand)
  return result.mini
}

test('the initial state is kept after updates', () => {
  const seen = expectSame((make) => {
    const store = make(counter)
    const initial = store.getState()
    store.getState().bump()
    return {
      count: store.getState().count,
      initialCount: store.getInitialState().count,
      keptInitial: store.getInitialState() === initial,
    }
  })
  expect(seen).toEqual({ count: 1, initialCount: 0, keptInitial: true })
})

test('updates merge, replace and run updaters the same way', () => {
  const seen = expectSame((make) => {
    const store = make(counter)
    store.setState({ count: 2 })
    const merged = Object.keys(store.getState())
    store.setState((state) => ({ label: `at ${state.count}` }))
    const label = store.getState().label
    const loose = make<{ kept?: number; dropped?: number }>(() => ({
      kept: 1,
      dropped: 2,
    }))
    loose.setState({ kept: 3 }, true)
    return { merged, label, replaced: Object.keys(loose.getState()) }
  })
  expect(seen.replaced).toEqual(['kept'])
})

test('listeners hear the state and the previous one, and skip unchanged updates', () => {
  const seen = expectSame((make) => {
    const store = make(counter)
    const heard: [number, number][] = []
    const unsubscribe = store.subscribe((state, previous) =>
      heard.push([state.count, previous.count])
    )
    store.setState({ count: 1 })
    store.setState((state) => state)
    store.setState(store.getState())
    store.setState({ count: 1 })
    unsubscribe()
    store.setState({ count: 5 })
    return heard
  })
  expect(seen).toEqual([
    [1, 0],
    [1, 1],
  ])
})

test('listeners can unsubscribe, subscribe and update while being notified', () => {
  expectSame((make) => {
    const store = make(counter)
    const heard: string[] = []
    const stopFirst = store.subscribe((state) => {
      heard.push(`first ${state.count}`)
      stopFirst()
      store.subscribe((late) => heard.push(`late ${late.count}`))
    })
    store.subscribe((state) => {
      heard.push(`second ${state.count}`)
      if (state.count < 3) store.setState({ count: state.count + 1 })
    })
    store.getState().bump()
    return heard
  })
})

test('a selector re-renders on the same updates', () => {
  expectSame((make) => {
    const store = make(counter)
    const even = mountSelector(store, (state) => state.count % 2 === 0)
    const label = mountSelector(store, (state) => state.label)
    const whole = mountSelector(store, (state) => state)
    Array.from({ length: 5 }, () => store.getState().bump())
    store.setState({ label: 'done' })
    even.unmount()
    store.getState().bump()
    return [even.mounted, label.mounted.renders, whole.mounted.renders]
  })
})

const random = (seed: number) => {
  const state = { seed }
  return () => {
    state.seed = (state.seed * 1_664_525 + 1_013_904_223) % 4_294_967_296
    return state.seed / 4_294_967_296
  }
}

test('random operations leave the same trace', () => {
  Array.from({ length: 20 }, (_, seed) =>
    expectSame((make) => {
      const next = random(seed)
      const store = make(counter)
      const trace: unknown[] = []
      const stops: (() => void)[] = []
      Array.from({ length: 200 }, (_step, step) => {
        const roll = next()
        if (roll < 0.2)
          stops.push(
            store.subscribe((state, previous) =>
              trace.push([step, state.count, previous.count, state.label])
            )
          )
        else if (roll < 0.3)
          stops.splice(Math.floor(next() * stops.length), 1)[0]?.()
        else if (roll < 0.5) store.getState().bump()
        else if (roll < 0.7) store.setState({ label: `step ${step % 3}` })
        else if (roll < 0.8) store.setState((state) => state)
        else if (roll < 0.9)
          store.setState({ ...store.getState(), count: step }, true)
        else store.setState((state) => ({ count: state.count * 2 }))
        return trace.push(store.getState().count)
      })
      return trace
    })
  )
})

test('the hook carries the same store methods', () => {
  const zustand = create(counter)
  const mini = createMini(counter)
  mini.getState().bump()
  zustand.getState().bump()
  expect(mini.getState().count).toBe(zustand.getState().count)
  expect(mini.getInitialState().count).toBe(zustand.getInitialState().count)
  expect(Object.keys(mini).sort()).toEqual(Object.keys(zustand).sort())
})

test('every benchmark load computes the same result', () => {
  LOADS.forEach((load) => {
    const result = both((make) => {
      const run = load.prepare(make)
      return [run(), run()]
    })
    expect([load.name, result.mini]).toEqual([load.name, result.zustand])
    expect(result.mini.every((value) => value > 0)).toBe(true)
  })
})
