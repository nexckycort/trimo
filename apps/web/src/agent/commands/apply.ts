import {
  applyEdits,
  checkTargets,
  AgentError,
  EditOp,
  summarizeProject,
} from '@trimo/agent'
import { projectEndUs, type Asset } from '@trimo/core'
import { Schema } from 'effect'
import { editAsAgent, editorStore } from '@/editor/editor-store'
import {
  STICKERS,
  stickerAsset,
  stickerMedia,
} from '@/editor/stickers/stickers'
import { mediaSettled, mediaStore } from '@/media/media-store'
import { removeFile } from '@/storage/opfs'
import type { AgentCommandHandler } from '../dispatch'
import { editChanges } from '../iteration/project-diff'
import { checkRevision, currentRevision } from '../revision'
import { withHeartbeat } from './heartbeat'
import { importUploads, UploadDescriptor } from './media'
import { mediaRefs } from './media-refs'
import { originalsReady } from './model'
import { currentState } from './state'

const ApplyParams = Schema.Struct({
  ops: Schema.Array(EditOp).check(
    Schema.isMinLength(1),
    Schema.isMaxLength(500)
  ),
  ifRevision: Schema.optional(Schema.Int),
  dryRun: Schema.optional(Schema.Boolean),
  strict: Schema.optional(Schema.Boolean),
  wait: Schema.optional(Schema.Literals(['none', 'media', 'proxies'])),
  returnState: Schema.optional(Schema.Boolean),
  uploads: Schema.optional(
    Schema.Array(UploadDescriptor).check(Schema.isMaxLength(50))
  ),
})

export const apply: AgentCommandHandler = async (params, context) => {
  const decoded = Schema.decodeUnknownResult(ApplyParams)(params)
  if (decoded._tag === 'Failure')
    throw new AgentError(
      'bad_request',
      'Invalid edit request',
      String(decoded.failure)
    )
  const ops = decoded.success.ops
  const before = editorStore.state.history.present
  if (!before.id)
    throw new AgentError('no_project', 'Open a project before editing')
  checkRevision(decoded.success.ifRevision)
  const targetError = checkTargets(before, ops)[0]
  if (targetError)
    throw new AgentError(
      targetError.code,
      `${targetError.message} at edit ${targetError.index}`
    )
  const uploaded = await importUploads(decoded.success, ops, context.signal)
  const committed = await commitWithMedia(
    before,
    decoded.success,
    uploaded,
    context
  ).catch(async (error: unknown) => {
    await removeUploads(uploaded)
    throw error
  })
  await removeUploads(
    uploaded.filter(
      (asset) =>
        decoded.success.dryRun ||
        committed.after.assets[asset.id]?.uri !== asset.uri
    )
  )
  return report(committed, decoded.success, uploaded, context)
}

const removeUploads = (uploaded: readonly Asset[]) =>
  Promise.all(uploaded.map((asset) => removeFile(asset.uri)))

const commitWithMedia = async (
  before: typeof editorStore.state.history.present,
  options: typeof ApplyParams.Type,
  uploaded: readonly Asset[],
  context: Parameters<AgentCommandHandler>[1]
) => {
  if (editorStore.state.history.present.id !== before.id)
    throw new AgentError(
      'project_changed',
      'The open project changed during the upload'
    )
  const ops = options.ops
  const stickers = await resolveStickers(ops, options.dryRun)
  if (context.signal.aborted)
    throw new AgentError('cancelled', 'The edit was cancelled')
  const base = editorStore.state.history.present
  if (base.id !== before.id)
    throw new AgentError(
      'project_changed',
      'The open project changed during the edit'
    )
  checkRevision(options.ifRevision)
  const media = (ref: MediaRef): Asset | undefined => {
    if ('assetId' in ref) return base.assets[ref.assetId]
    if ('sticker' in ref) return stickers.get(ref.sticker)
    if ('upload' in ref) return uploaded[ref.upload]
    return undefined
  }
  const missingMedia = mediaRefs(ops).find((ref) => !media(ref))
  if (missingMedia)
    throw new AgentError('not_found', 'A media reference was not found')
  const outcome = applyEdits(
    base,
    ops,
    { media, newId: () => crypto.randomUUID() },
    options.strict
  )
  if (outcome._tag === 'Rejected')
    throw new AgentError(
      outcome.code,
      `${outcome.message} at edit ${outcome.index}`
    )
  if (editorStore.state.history.present.id !== base.id)
    throw new AgentError(
      'project_changed',
      'The open project changed during the edit'
    )
  const batch = options.dryRun
    ? null
    : editAsAgent(() => outcome.project, ops.length)
  const after = options.dryRun
    ? outcome.project
    : editorStore.state.history.present
  return { base, after, outcome, batch, revision: currentRevision() }
}

const report = async (
  committed: Awaited<ReturnType<typeof commitWithMedia>>,
  options: typeof ApplyParams.Type,
  uploaded: readonly Asset[],
  context: Parameters<AgentCommandHandler>[1]
) => {
  const after = committed.after
  const assetIds = Object.keys(after.assets).filter(
    (id) => !(id in committed.base.assets)
  )
  if (!options.dryRun)
    await waitForMedia(
      assetIds,
      options.wait ?? 'media',
      context.signal,
      context.progress
    )
  return {
    revision: options.dryRun ? committed.revision : currentRevision(),
    durationUs: projectEndUs(after),
    created: committed.outcome.created,
    unchanged: committed.outcome.unchanged,
    ...(!options.dryRun && { touchedIds: committed.batch?.touchedIds ?? [] }),
    ...(options.dryRun && {
      dryRun: true,
      changed: committed.base !== after,
      changes: editChanges(committed.base, after),
      ...(options.returnState !== false && {
        proposal: summarizeProject(after),
      }),
    }),
    assets: assetIds.flatMap((assetId) => {
      const asset = after.assets[assetId]
      return asset
        ? [
            {
              assetId,
              upload: uploaded.findIndex((item) => item.id === assetId),
              kind: asset.kind,
              durationUs: asset.durationUs,
              width: asset.width,
              height: asset.height,
            },
          ]
        : []
    }),
    ...(!options.dryRun &&
      options.returnState !== false && { state: await currentState() }),
  }
}

type MediaRef = Extract<EditOp, { op: 'add_clip' }>['media']

const resolveStickers = async (ops: readonly EditOp[], dryRun?: boolean) => {
  const names = [
    ...new Set(
      mediaRefs(ops).flatMap((ref) => ('sticker' in ref ? [ref.sticker] : []))
    ),
  ]
  const resolved = await Promise.all(
    names.map(async (name) => {
      const sticker = STICKERS.find((item) => item.name === name)
      if (!sticker)
        throw new AgentError('not_found', `Sticker ${name} was not found`)
      const asset = dryRun ? stickerAsset(sticker) : await stickerMedia(sticker)
      if (!asset)
        throw new AgentError(
          'unsupported_media',
          `Sticker ${name} could not be loaded`
        )
      return { name, asset }
    })
  )
  return new Map(resolved.map(({ name, asset }) => [name, asset]))
}

const waitForMedia = async (
  assetIds: readonly string[],
  wait: 'none' | 'media' | 'proxies',
  signal: AbortSignal,
  progress: (fraction: number, message?: string) => void
) => {
  if (wait === 'none' || assetIds.length === 0) return
  if (wait === 'proxies') {
    let settled = 0
    await withHeartbeat(
      abortable(
        Promise.all(
          assetIds.map((assetId) =>
            mediaSettled([assetId]).then(() => {
              settled += 1
              progress(
                settled / assetIds.length,
                `Prepared ${settled} of ${assetIds.length} media items`
              )
            })
          )
        ),
        signal
      ),
      () =>
        progress(
          settled / assetIds.length,
          `Still preparing ${assetIds.length - settled} media items`
        )
    )
    return
  }
  await waitForOriginals(assetIds, signal)
}

const waitForOriginals = (assetIds: readonly string[], signal: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    let subscription: ReturnType<typeof mediaStore.subscribe> | undefined
    const cleanup = () => {
      subscription?.unsubscribe()
      signal.removeEventListener('abort', abort)
    }
    const check = () => {
      if (
        originalsReady(
          assetIds,
          mediaStore.state.originals,
          mediaStore.state.missing
        )
      ) {
        cleanup()
        resolve()
      }
    }
    const abort = () => {
      cleanup()
      reject(new AgentError('cancelled', 'The edit was cancelled'))
    }
    subscription = mediaStore.subscribe(check)
    signal.addEventListener('abort', abort, { once: true })
    if (signal.aborted) abort()
    check()
  })

const abortable = <T>(promise: Promise<T>, signal: AbortSignal) =>
  new Promise<T>((resolve, reject) => {
    if (signal.aborted) {
      reject(new AgentError('cancelled', 'The edit was cancelled'))
      return
    }
    const abort = () =>
      reject(new AgentError('cancelled', 'The edit was cancelled'))
    signal.addEventListener('abort', abort, { once: true })
    promise.then(
      (value) => {
        signal.removeEventListener('abort', abort)
        resolve(value)
      },
      (error: unknown) => {
        signal.removeEventListener('abort', abort)
        reject(error)
      }
    )
  })
