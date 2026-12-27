import { createStore } from '@tanstack/react-store'
import type { ProxyProgress } from '@trimo/core'
import { reportError } from '@/nexo/nexo'

const state: {
  tail: Promise<unknown>
  waiting: Set<{ assetId: string; cancelled: boolean }>
  running: { assetId: string; done: Promise<File | null> } | null
} = { tail: Promise.resolve(), waiting: new Set(), running: null }

export const proxyProgress = createStore<ProxyProgress>({})

const pending = new Map<string, Promise<File | null>>()
const gate: { held: Promise<void> | null; release: () => void } = {
  held: null,
  release: () => {},
}

export const holdProxyQueue = () => {
  gate.held = new Promise((resolve) => {
    gate.release = resolve
  })
}

export const releaseProxyQueue = () => {
  gate.release()
  gate.held = null
}

export const queueProxy = (assetId: string, source: Blob) => {
  const job = { assetId, cancelled: false }
  state.waiting.add(job)
  setProgress(assetId, 0)
  const proxy = state.tail.then(async () => {
    await gate.held
    state.waiting.delete(job)
    if (job.cancelled) return null
    const done = import('@trimo/web-engine')
      .then((engine) =>
        engine.createProxy(assetId, source, (progress) =>
          setProgress(assetId, progress)
        )
      )
      .catch((error: unknown) => {
        if (!(error instanceof Error && error.name === 'AbortError'))
          reportError(error, { area: 'proxy' })
        return null
      })
    state.running = { assetId, done }
    return done.finally(() => {
      state.running = null
    })
  })
  state.tail = proxy
  pending.set(assetId, proxy)
  void proxy.finally(() => {
    if (pending.get(assetId) === proxy) pending.delete(assetId)
    if (pending.size > 0) return setProgress(assetId, 1)
    proxyProgress.setState(() => ({}))
  })
  return proxy
}

const setProgress = (assetId: string, progress: number) =>
  proxyProgress.setState((current) => ({ ...current, [assetId]: progress }))

export const pendingProxy = (assetId: string) => pending.get(assetId) ?? null

export const cancelProxies = (assetIds: ReadonlySet<string>) => {
  state.waiting.forEach((job) => {
    if (assetIds.has(job.assetId)) job.cancelled = true
  })
  return state.running && assetIds.has(state.running.assetId)
    ? state.running.done
    : Promise.resolve(null)
}
