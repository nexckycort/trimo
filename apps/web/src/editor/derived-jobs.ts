import { createStore } from '@tanstack/react-store'
import type { Asset } from '@trimo/core'
import { mediaStore } from '@/media/media-store'
import { readFile } from '@/storage/opfs'

export const derivedJobs = createStore<Readonly<Record<string, number>>>({})

const controllers = new Map<string, AbortController>()

export const isDerivedJobRunning = (itemId: string) => controllers.has(itemId)

export const runDerivedJob = async <T>(
  itemId: string,
  run: (
    signal: AbortSignal,
    onProgress: (progress: number) => void
  ) => Promise<T>
) => {
  const controller = new AbortController()
  controllers.set(itemId, controller)
  setProgress(itemId, 0)
  try {
    return await run(controller.signal, (progress) =>
      setProgress(itemId, Math.floor(progress * 100) / 100)
    )
  } finally {
    if (controllers.get(itemId) === controller) controllers.delete(itemId)
    derivedJobs.setState((state) =>
      Object.fromEntries(Object.entries(state).filter(([id]) => id !== itemId))
    )
  }
}

export const cancelDerivedJob = (itemId: string) =>
  controllers.get(itemId)?.abort()

export const cancelDerivedJobs = () =>
  controllers.forEach((controller) => controller.abort())

export const isCancelled = (error: unknown) =>
  error instanceof DOMException && error.name === 'AbortError'

export const originalFile = async (asset: Asset) =>
  mediaStore.state.originals[asset.id] ?? (await readFile(asset.uri))

const setProgress = (itemId: string, progress: number) =>
  derivedJobs.setState((state) =>
    state[itemId] === progress ? state : { ...state, [itemId]: progress }
  )
