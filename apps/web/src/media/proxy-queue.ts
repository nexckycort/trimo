const state: {
  tail: Promise<unknown>
  waiting: Set<{ assetId: string; cancelled: boolean }>
  running: { assetId: string; done: Promise<File | null> } | null
} = { tail: Promise.resolve(), waiting: new Set(), running: null }

const pending = new Map<string, Promise<File | null>>()
let proxyGate: Promise<void> | null = null
let releaseProxyGate: (() => void) | null = null

export const holdProxyQueue = () => {
  proxyGate = new Promise((resolve) => {
    releaseProxyGate = resolve
  })
}

export const releaseProxyQueue = () => {
  releaseProxyGate?.()
  proxyGate = null
  releaseProxyGate = null
}

export const queueProxy = (assetId: string, source: Blob) => {
  const job = { assetId, cancelled: false }
  state.waiting.add(job)
  const proxy = state.tail.then(async () => {
    await proxyGate
    state.waiting.delete(job)
    if (job.cancelled) return null
    const done = import('@trimo/web-engine')
      .then((engine) => engine.createProxy(assetId, source))
      .catch(() => null)
    state.running = { assetId, done }
    return done.finally(() => {
      state.running = null
    })
  })
  state.tail = proxy
  pending.set(assetId, proxy)
  void proxy.finally(() => {
    if (pending.get(assetId) === proxy) pending.delete(assetId)
  })
  return proxy
}

export const pendingProxy = (assetId: string) => pending.get(assetId) ?? null

export const cancelProxies = (assetIds: ReadonlySet<string>) => {
  state.waiting.forEach((job) => {
    if (assetIds.has(job.assetId)) job.cancelled = true
  })
  return state.running && assetIds.has(state.running.assetId)
    ? state.running.done
    : Promise.resolve(null)
}
