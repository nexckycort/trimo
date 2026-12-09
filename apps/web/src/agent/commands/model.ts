import { AgentError, summarizeProject } from '@trimo/agent'
import type { Project } from '@trimo/core'
import type { MediaFiles } from '@/media/preview-sources'

export const routeForPath = (pathname: string) =>
  pathname === '/'
    ? 'projects'
    : pathname.startsWith('/editor/')
      ? 'editor'
      : 'other'

export const createStateSnapshot = (input: {
  project: Project | null
  mediaFiles: MediaFiles
  pendingProxies: ReadonlySet<string>
  revision: number
  playheadUs: number
  playing: boolean
  selection: { scope: string; id: string } | null
  canUndo: boolean
  canRedo: boolean
  proxiesPending: number
  stabilizationPending: number
  exporting: boolean
  route: 'projects' | 'editor' | 'other'
  tabVisible: boolean
  gpu: boolean
  detail: 'summary' | 'full'
}) => {
  const summary = input.project ? summarizeProject(input.project) : null
  return {
    revision: input.revision,
    project: summary
      ? {
          ...summary,
          assets: summary.assets.map((asset) => ({
            ...asset,
            original: input.mediaFiles.originals[asset.id]
              ? 'ready'
              : input.mediaFiles.missing[asset.id]
                ? 'missing'
                : 'loading',
            proxy: input.mediaFiles.proxies[asset.id]
              ? 'ready'
              : input.pendingProxies.has(asset.id)
                ? 'pending'
                : 'none',
          })),
        }
      : null,
    playheadUs: input.playheadUs,
    playing: input.playing,
    selection: input.selection,
    canUndo: input.canUndo,
    canRedo: input.canRedo,
    jobs: {
      proxiesPending: input.proxiesPending,
      stabilizationPending: input.stabilizationPending,
      exporting: input.exporting,
    },
    view: { route: input.route, tabVisible: input.tabVisible, gpu: input.gpu },
    ...(input.detail === 'full' &&
      input.project && { projectFile: input.project }),
  }
}

export const originalsReady = (
  assetIds: readonly string[],
  loaded: Readonly<Record<string, unknown>>,
  missing: Readonly<Record<string, true>>
) => assetIds.every((id) => Boolean(loaded[id] || missing[id]))

export const historyResult = (
  applied: number,
  revision: number,
  canUndo: boolean,
  canRedo: boolean
) => ({ applied, revision, canUndo, canRedo })

export const transportResult = (playing: boolean, playheadUs: number) => ({
  playing,
  playheadUs,
})

export const projectList = (
  entries: readonly {
    id: string
    name: string
    durationUs: number
    clipCount: number
    updatedAt: number
    openedAt: number
  }[]
) => ({ projects: entries })

export const settlesWithin = (
  promise: Promise<unknown>,
  timeoutMs: number,
  signal?: AbortSignal
) =>
  new Promise<boolean>((resolve, reject) => {
    const cleanup = () => {
      clearTimeout(timeout)
      signal?.removeEventListener('abort', abort)
    }
    const abort = () => {
      cleanup()
      reject(new AgentError('cancelled', 'The readiness wait was cancelled'))
    }
    const timeout = setTimeout(() => {
      cleanup()
      resolve(false)
    }, timeoutMs)
    signal?.addEventListener('abort', abort, { once: true })
    if (signal?.aborted) return abort()
    promise.then(
      () => {
        cleanup()
        resolve(true)
      },
      (error: unknown) => {
        cleanup()
        reject(error)
      }
    )
  })
