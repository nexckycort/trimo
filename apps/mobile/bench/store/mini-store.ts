import { useSyncExternalStore } from 'react'
import type { StateCreator, StoreApi } from 'zustand/vanilla'

type Listener<T> = Parameters<StoreApi<T>['subscribe']>[0]

type Update<T> = T | Partial<T> | ((current: T) => T | Partial<T>)

type UseMiniStore<T> = {
  (): T
  <U>(selector: (state: T) => U): U
} & StoreApi<T>

export const createMiniStore = <T>(init: StateCreator<T>): StoreApi<T> => {
  const listeners = new Set<Listener<T>>()
  let state: T
  const setState: StoreApi<T>['setState'] = (
    update: Update<T>,
    replace?: boolean
  ) => {
    const next = isUpdater(update) ? update(state) : update
    if (Object.is(next, state)) return
    const previous = state
    state = isWhole(next, replace) ? next : { ...state, ...next }
    listeners.forEach((listener) => listener(state, previous))
  }
  const store: StoreApi<T> = {
    setState,
    getState: () => state,
    getInitialState: () => initial,
    subscribe: (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
  }
  const initial = (state = init(setState, store.getState, store))
  return store
}

export const createMini = <T>(init: StateCreator<T>): UseMiniStore<T> => {
  const store = createMiniStore(init)
  const useStore = <U>(selector?: (state: T) => U) =>
    useSyncExternalStore(
      store.subscribe,
      () => (selector ? selector(store.getState()) : store.getState()),
      () =>
        selector ? selector(store.getInitialState()) : store.getInitialState()
    )
  return Object.assign(useStore, store)
}

const isUpdater = <T>(
  update: Update<T>
): update is (current: T) => T | Partial<T> => typeof update === 'function'

const isWhole = <T>(
  next: T | Partial<T>,
  replace: boolean | undefined
): next is T => replace ?? (typeof next !== 'object' || next === null)
