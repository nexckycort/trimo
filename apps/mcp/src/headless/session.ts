import {
  AgentError,
  applyEdits,
  diffProjects,
  EditOp,
  editChanges,
  iterationSchemas,
  keyframes,
  layoutDiagnostics,
  mediaRefs,
  projectTimeRange,
  summarizeProject,
  validateProject,
} from '@trimo/agent'
import {
  commit,
  createHistory,
  projectEndUs,
  redo,
  undo,
  type Project,
} from '@trimo/core'
import { Schema } from 'effect'
import type { ToolContext } from '../tools/registry.js'
import { projectCheckpoints } from './checkpoints.js'
import { openProjectFile } from './project-file.js'

const Apply = Schema.Struct({
  ops: Schema.Array(EditOp).check(
    Schema.isMinLength(1),
    Schema.isMaxLength(500)
  ),
  ifRevision: Schema.optionalKey(Schema.Int),
  dryRun: Schema.optionalKey(Schema.Boolean),
  strict: Schema.optionalKey(Schema.Boolean),
  wait: Schema.optionalKey(Schema.Literals(['none', 'media', 'proxies'])),
  returnState: Schema.optionalKey(Schema.Boolean),
})
const State = Schema.Struct({
  detail: Schema.optionalKey(Schema.Literals(['summary', 'full'])),
})
const CheckpointName = Schema.Struct({
  name: Schema.Trimmed.check(Schema.isMinLength(1), Schema.isMaxLength(80)),
  ifRevision: Schema.optionalKey(Schema.Int),
})
const playheadUs = 0
const Steps = Schema.Struct({ steps: Schema.optionalKey(Schema.Int) })

export const requiresEditor = (tool: string) =>
  new AgentError(
    'requires_editor',
    `${tool} requires the paired Trimo web editor`,
    'Import the saved .trimo archive in Trimo and call connect to pair, or rerun the CLI command without --project'
  )

export const createFileSession = () => {
  let revision = 0
  let active: ReturnType<typeof projectSession> | undefined
  let pending: Promise<unknown> | undefined
  const requireClean = () => {
    if (active?.dirty)
      throw new AgentError(
        'invalid',
        'Save the open project with save_project_file first'
      )
  }

  return {
    get active() {
      return active
    },
    run<T>(task: () => Promise<T>) {
      const running = (pending ?? Promise.resolve()).then(task)
      const finished = running
        .catch(() => undefined)
        .finally(() => {
          if (pending === finished) pending = undefined
        })
      pending = finished
      return running
    },
    get pending() {
      return pending
    },
    async open(path: string, discardChanges = false) {
      if (!discardChanges) requireClean()
      const file = await openProjectFile(path)
      active = projectSession(
        file,
        () => ++revision,
        () => revision
      )
      revision += 1
      return {
        path: file.path,
        format: file.archive ? 'archive' : 'json',
        migratedFrom: file.migratedFrom,
        revision,
        project: summarizeProject(file.project),
      }
    },
    requireClean,
    close() {
      active = undefined
    },
  }
}

const projectSession = (
  file: Awaited<ReturnType<typeof openProjectFile>>,
  nextRevision: () => number,
  currentRevision: () => number
) => {
  let history = createHistory(file.project)
  let saved = file.project
  let needsMigration = file.migratedFrom !== null
  const checkpoints = projectCheckpoints(file.path, file.project.id)
  const historyState = () => ({
    revision: currentRevision(),
    canUndo: history.past.length > 0,
    canRedo: history.future.length > 0,
  })
  const assertRevision = (expected?: number) => {
    if (expected !== undefined && expected !== currentRevision())
      throw new AgentError(
        'stale_state',
        'Project revision changed',
        `Current revision is ${currentRevision()}`
      )
  }
  const edit = (project: Project) => {
    if (project === history.present) return
    history = commit(history, { ...project, updatedAt: Date.now() })
    nextRevision()
  }
  const state = async (detail?: 'summary' | 'full') => {
    const project = history.present
    const summary = summarizeProject(project)
    return {
      ...historyState(),
      mode: 'headless',
      path: file.path,
      dirty: project !== saved,
      project: {
        ...summary,
        assets: await Promise.all(
          summary.assets.map(async (asset) => ({
            ...asset,
            original: (await file.hasMedia(project.assets[asset.id]!.uri))
              ? 'ready'
              : 'missing',
          }))
        ),
      },
      playheadUs,
      playing: false,
      selection: null,
      jobs: { proxiesPending: 0, stabilizationPending: 0, exporting: false },
      view: { route: 'editor', tabVisible: false, gpu: false },
      ...(detail === 'full' && { projectFile: project }),
    }
  }
  return {
    get dirty() {
      return history.present !== saved
    },
    async save(ifRevision?: number) {
      assertRevision(ifRevision)
      if (!needsMigration && history.present === saved)
        return { path: file.path, revision: currentRevision(), saved: false }
      const result = await file.save(history.present)
      needsMigration = false
      saved = history.present
      return { ...result, revision: currentRevision(), saved: true }
    },
    async call(command: string, request: unknown, context?: ToolContext) {
      context?.signal?.throwIfAborted()
      const project = history.present
      switch (command) {
        case 'state.get':
          return state(Schema.decodeUnknownSync(State)(request).detail)
        case 'edit.apply': {
          const options = Schema.decodeUnknownSync(Apply)(request)
          assertRevision(options.ifRevision)
          const refs = mediaRefs(options.ops)
          if (refs.some((ref) => !('assetId' in ref)))
            throw requiresEditor('Importing media or using stickers')
          const media = (ref: (typeof refs)[number]) =>
            'assetId' in ref && Object.hasOwn(project.assets, ref.assetId)
              ? project.assets[ref.assetId]
              : undefined
          if (refs.some((ref) => !media(ref)))
            throw new AgentError('not_found', 'A media reference was not found')
          const outcome = applyEdits(
            project,
            options.ops,
            { media, newId: () => crypto.randomUUID() },
            options.strict
          )
          if (outcome._tag === 'Rejected')
            throw new AgentError(
              outcome.code,
              `${outcome.message} at edit ${outcome.index}`
            )
          if (options.dryRun)
            return {
              revision: currentRevision(),
              durationUs: projectEndUs(outcome.project),
              created: outcome.created,
              unchanged: outcome.unchanged,
              dryRun: true,
              changed: outcome.project !== project,
              changes: editChanges(project, outcome.project),
              ...(options.returnState !== false && {
                proposal: summarizeProject(outcome.project),
              }),
              assets: [],
            }
          edit(outcome.project)
          return {
            revision: currentRevision(),
            durationUs: projectEndUs(history.present),
            created: outcome.created,
            unchanged: outcome.unchanged,
            assets: [],
            ...(options.returnState !== false && { state: await state() }),
          }
        }
        case 'edit.undo':
        case 'edit.redo': {
          const steps = Schema.decodeUnknownSync(Steps)(request).steps ?? 1
          const step = command === 'edit.undo' ? undo : redo
          let applied = 0
          while (applied < steps) {
            const next = step(history)
            if (next === history) break
            history = next
            nextRevision()
            applied += 1
          }
          return { applied, ...historyState() }
        }
        case 'iteration.inspect_keyframes': {
          const options = Schema.decodeUnknownSync(
            iterationSchemas.inspect_keyframes
          )(request)
          return {
            layers: keyframes(
              project,
              projectTimeRange(project, options),
              options.layerId
            ),
          }
        }
        case 'iteration.inspect_layout': {
          const options = Schema.decodeUnknownSync(
            iterationSchemas.inspect_layout
          )(request)
          return layoutDiagnostics(project, projectTimeRange(project, options))
        }
        case 'iteration.validate_project': {
          const missing = await Promise.all(
            Object.values(project.assets).map(async (asset) =>
              (await file.hasMedia(asset.uri))
                ? []
                : [[asset.id, true] as const]
            )
          )
          return validateProject(project, Object.fromEntries(missing.flat()))
        }
        case 'checkpoints.save': {
          const options = Schema.decodeUnknownSync(CheckpointName)(request)
          assertRevision(options.ifRevision)
          return checkpoints.save(options.name, currentRevision(), project)
        }
        case 'checkpoints.list':
          return checkpoints.list()
        case 'checkpoints.delete':
          return checkpoints.remove(
            Schema.decodeUnknownSync(CheckpointName)(request).name
          )
        case 'checkpoints.restore': {
          const options = Schema.decodeUnknownSync(CheckpointName)(request)
          assertRevision(options.ifRevision)
          const checkpoint = await checkpoints.load(options.name)
          const assets = [
            ...Object.values(checkpoint.project.assets),
            ...Object.values(checkpoint.project.luts ?? {}),
            ...Object.values(checkpoint.project.fonts ?? {}),
          ]
          const unavailable = await Promise.all(
            assets.map(async (asset) =>
              (await file.hasMedia(asset.uri)) ? undefined : asset.id
            )
          )
          const missing = unavailable.find((id) => id !== undefined)
          if (missing !== undefined)
            throw new AgentError(
              'not_found',
              `Checkpoint media unavailable: ${missing}`
            )
          context?.signal?.throwIfAborted()
          assertRevision(options.ifRevision)
          edit(checkpoint.project)
          return {
            name: checkpoint.name,
            projectId: project.id,
            revision: currentRevision(),
          }
        }
        case 'iteration.compare_revisions': {
          const options = Schema.decodeUnknownSync(
            iterationSchemas.compare_revisions
          )(request)
          const [before, after] = await Promise.all([
            checkpoints.load(options.before),
            checkpoints.load(options.after),
          ])
          return {
            before: { name: before.name, revision: before.revision },
            after: { name: after.name, revision: after.revision },
            diff: diffProjects(before.project, after.project),
          }
        }
        default:
          throw requiresEditor(command)
      }
    },
  }
}
