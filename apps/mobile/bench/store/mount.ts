import type { StoreApi } from 'zustand/vanilla'

export const mountSelector = <T, U>(
  store: StoreApi<T>,
  selector: (state: T) => U
) => {
  const mounted = { snapshot: selector(store.getState()), renders: 1 }
  const unmount = store.subscribe(() => {
    const next = selector(store.getState())
    if (Object.is(next, mounted.snapshot)) return
    mounted.snapshot = next
    mounted.renders += 1
  })
  return { mounted, unmount }
}
