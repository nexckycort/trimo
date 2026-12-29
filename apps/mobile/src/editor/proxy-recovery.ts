import { rootCause } from '@/lib/error-causes'

type Lifecycle = {
  currentState: string | null | undefined
  addEventListener: (
    event: 'change',
    listener: (state: string) => void
  ) => {
    remove: () => void
  }
}

export const buildInForeground = async <T>(
  app: Lifecycle,
  build: () => Promise<T>
) => {
  let interrupted = false
  const active = () =>
    new Promise<void>((resolve) => {
      if (app.currentState !== 'background' && app.currentState !== 'inactive')
        return resolve()
      const listener = app.addEventListener('change', (state) => {
        if (state !== 'active') return
        listener.remove()
        resolve()
      })
    })
  await active()
  const listener = app.addEventListener('change', (state) => {
    if (state === 'background' || state === 'inactive') interrupted = true
  })
  try {
    return await build()
  } catch (error) {
    const cause = rootCause(error)
    const revoked =
      cause === 'Operation Interrupted' || cause === 'Operación interrumpida'
    if (!interrupted && !revoked && app.currentState === 'active') throw error
    if (!interrupted && !revoked && !app.currentState) throw error
    if (revoked && app.currentState === 'active')
      await new Promise((resolve) => setTimeout(resolve, 250))
  } finally {
    listener.remove()
  }
  await active()
  return build()
}

export const invalidProxySamples = (error: unknown) => {
  const cause = rootCause(error)
  return cause === 'Invalid Nal units' || cause === 'Invalid sample cursor'
}

export const warmupFailures = () => {
  const failures = new Map<string, string>()
  return {
    remember(id: string, identity: string, error: unknown) {
      if (invalidProxySamples(error)) failures.set(id, identity)
    },
    matches: (id: string, identity: string) => failures.get(id) === identity,
    forget: (id: string) => failures.delete(id),
  }
}
