import { AgentError } from '@trimo/agent'
import type { Project } from '@trimo/core'
import { Schema } from 'effect'
import { editorStore } from '@/editor/editor-store'
import { pendingCount, waitForStabilization } from '@/export/stabilization-wait'
import { mediaSettled, mediaStore } from '@/media/media-store'
import { pendingProxy } from '@/media/proxy-queue'
import { decodeParams } from '../decode-params'
import type { AgentCommandHandler } from '../dispatch'
import { withHeartbeat } from './heartbeat'
import { settlesWithin } from './model'

const ReadyParams = Schema.Struct({
  media: Schema.optional(Schema.Boolean),
  stabilization: Schema.optional(Schema.Boolean),
  timeoutMs: Schema.optional(
    Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 600_000 }))
  ),
})

export const pendingWork = (
  project: Project,
  media: boolean,
  stabilization: number
) => ({
  proxies: media
    ? Object.values(project.assets).filter(
        (asset) =>
          (!mediaStore.state.originals[asset.id] &&
            !mediaStore.state.missing[asset.id]) ||
          pendingProxy(asset.id)
      ).length
    : 0,
  stabilization,
})

export const waitUntilReady: AgentCommandHandler = async (params, context) => {
  const input = decodeParams(ReadyParams, params, 'Invalid readiness request')
  const project = editorStore.state.history.present
  if (!project.id)
    throw new AgentError(
      'no_project',
      'Open a project before waiting for media'
    )
  const media = input.media !== false
  const stabilization = input.stabilization === true
  const tasks: Promise<unknown>[] = []
  if (media) tasks.push(mediaSettled(Object.keys(project.assets)))
  let stopWaiting: (() => void) | undefined
  if (stabilization) {
    tasks.push(
      new Promise<void>((resolve) => {
        stopWaiting = waitForStabilization(project, resolve)
      })
    )
  }
  try {
    const ready = await withHeartbeat(
      settlesWithin(
        Promise.all(tasks),
        input.timeoutMs ?? 120_000,
        context.signal
      ),
      () => context.progress(0, 'Still waiting for media and stabilization')
    )
    return {
      ready,
      pending: pendingWork(
        project,
        media,
        stabilization ? pendingCount(project) : 0
      ),
    }
  } finally {
    stopWaiting?.()
  }
}
