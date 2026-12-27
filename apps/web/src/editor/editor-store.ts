import { createStore, useSelector } from '@tanstack/react-store'
import {
  commit,
  createHistory,
  createProject,
  type History,
  HISTORY_LIMIT,
  type Project,
} from '@trimo/core'
import {
  NO_SAVED_STEPS,
  redoStep,
  type SavedSteps,
  undoStep,
} from '@trimo/core/undo-history'
import {
  changedEntities,
  restoreEntities,
  touchedIds,
  type ChangedEntity,
} from '@/agent/agent-history'
import { isSelectable, type Selection } from './selection'

export type EditorState = {
  history: History<Project>
  savedSteps: SavedSteps
  selection: Selection | null
  draft: Project | null
  agentTouchedIds: readonly string[]
  agentBatches: readonly AgentBatch[]
  changedSteps: readonly ChangedStep[]
}

export type AgentBatch = {
  id: string
  edits: number
  at: number
  sequence: number
  before: Project
  after: Project
  entities: readonly ChangedEntity[]
  touchedIds: readonly string[]
  reverted: boolean
}

export type ChangedStep = {
  sequence: number
  entities: readonly ChangedEntity[]
}

let changeSequence = 0

export const editorStore = createStore<EditorState>({
  history: createHistory(createProject({ id: '', name: '', now: 0 })),
  savedSteps: NO_SAVED_STEPS,
  selection: null,
  draft: null,
  agentTouchedIds: [],
  agentBatches: [],
  changedSteps: [],
})

export const openInEditor = (project: Project, savedSteps: SavedSteps) =>
  editorStore.setState(() => ({
    history: createHistory(project),
    savedSteps,
    selection: null,
    draft: null,
    agentTouchedIds: [],
    agentBatches: [],
    changedSteps: [],
  }))

export const edit = (change: (project: Project) => Project) =>
  commitChange(change)

export const editAsAgent = (
  change: (project: Project) => Project,
  edits: number
) => {
  const before = editorStore.state.history.present
  commitChange(change, true)
  const after = editorStore.state.history.present
  if (before === after) return null
  const entities = changedEntities(before, after)
  const sequence = ++changeSequence
  const batch: AgentBatch = {
    id: crypto.randomUUID(),
    edits,
    at: Date.now(),
    sequence,
    before,
    after,
    entities,
    touchedIds: touchedIds(entities),
    reverted: false,
  }
  editorStore.setState((state) => ({
    ...state,
    agentTouchedIds: batch.touchedIds,
    agentBatches: [batch, ...state.agentBatches].slice(0, 20),
    changedSteps: [...state.changedSteps, { sequence, entities }].slice(-100),
  }))
  return batch
}

const commitChange = (
  change: (project: Project) => Project,
  fromAgent = false
) =>
  editorStore.setState((state) => {
    const next = change(state.history.present)
    if (next === state.history.present)
      return state.draft ? { ...state, draft: null } : state
    const step = fromAgent
      ? null
      : {
          sequence: ++changeSequence,
          entities: changedEntities(state.history.present, next),
        }
    return {
      ...state,
      draft: null,
      history: commit(state.history, { ...next, updatedAt: Date.now() }),
      ...(!fromAgent && { agentTouchedIds: [] }),
      changedSteps: step
        ? [...state.changedSteps, step].slice(-100)
        : state.changedSteps,
      savedSteps:
        state.history.past.length >= HISTORY_LIMIT
          ? NO_SAVED_STEPS
          : state.savedSteps.future.length === 0
            ? state.savedSteps
            : { ...state.savedSteps, future: [] },
    }
  })

export const canRevertAgentBatch = (batch: AgentBatch) => {
  const state = editorStore.state
  if (batch.reverted) return { allowed: false, latest: false }
  if (state.history.present === batch.after)
    return { allowed: true, latest: true }
  if (state.history.future.includes(batch.after))
    return { allowed: false, latest: false }
  const historyIndex = state.history.past.indexOf(batch.after)
  if (historyIndex >= 0) {
    const laterProjects = [
      ...state.history.past.slice(historyIndex + 1),
      state.history.present,
    ]
    const relevant = new Set(batch.entities.map(({ key }) => key))
    let previous = batch.after
    for (const project of laterProjects) {
      if (
        changedEntities(previous, project).some(({ key }) => relevant.has(key))
      )
        return { allowed: false, latest: false }
      previous = project
    }
    return { allowed: true, latest: false }
  }
  if (
    state.changedSteps[0] &&
    state.changedSteps[0].sequence > batch.sequence + 1
  )
    return { allowed: false, latest: false }
  const ids = new Set(batch.entities.map(({ key }) => key))
  const conflict = state.changedSteps.some(
    (step) =>
      step.sequence > batch.sequence &&
      step.entities.some((entity) => ids.has(entity.key))
  )
  return { allowed: !conflict, latest: false }
}

export const revertAgentBatch = (batchId: string) => {
  const batch = editorStore.state.agentBatches.find(
    (item) => item.id === batchId
  )
  if (!batch) return { allowed: false, reason: 'missing' as const }
  const eligibility = canRevertAgentBatch(batch)
  if (!eligibility.allowed)
    return { allowed: false, reason: 'conflict' as const }
  if (eligibility.latest) {
    editorStore.setState((state) => ({
      ...state,
      ...undoStep(state),
      draft: null,
      agentTouchedIds: [],
      agentBatches: state.agentBatches.map((item) =>
        item.id === batchId ? { ...item, reverted: true } : item
      ),
    }))
  } else {
    commitChange((project) =>
      restoreEntities(batch.before, project, batch.entities)
    )
    editorStore.setState((state) => ({
      ...state,
      agentBatches: state.agentBatches.map((item) =>
        item.id === batchId ? { ...item, reverted: true } : item
      ),
    }))
  }
  return { allowed: true }
}

export const annotate = (change: (project: Project) => Project) =>
  editorStore.setState((state) => ({
    ...state,
    history: {
      past: state.history.past.map(change),
      present: change(state.history.present),
      future: state.history.future.map(change),
    },
    draft: state.draft && change(state.draft),
  }))

export const startPreview = () =>
  editorStore.setState((state) => ({ ...state, draft: state.history.present }))

export const previewEdit = (change: (project: Project) => Project) =>
  editorStore.setState((state) => {
    if (!state.draft) return state
    const draft = change(state.history.present)
    return draft === state.draft ? state : { ...state, draft }
  })

export const commitPreview = () => {
  const draft = editorStore.state.draft
  if (draft) edit(() => draft)
}

export const cancelPreview = () =>
  editorStore.setState((state) =>
    state.draft ? { ...state, draft: null } : state
  )

export const select = (selection: Selection | null) =>
  editorStore.setState((state) =>
    state.selection?.scope === selection?.scope &&
    state.selection?.id === selection?.id
      ? state
      : { ...state, selection, draft: null }
  )

export const undoEdit = () =>
  editorStore.setState((state) => ({
    ...state,
    ...undoStep(state),
    draft: null,
  }))

export const redoEdit = () =>
  editorStore.setState((state) => ({
    ...state,
    ...redoStep(state),
    draft: null,
  }))

export const canUndo = (state: EditorState) =>
  state.history.past.length > 0 || state.savedSteps.past.length > 0

export const canRedo = (state: EditorState) =>
  state.history.future.length > 0 || state.savedSteps.future.length > 0

export const currentSelection = (state: EditorState) =>
  state.selection && isSelectable(state.history.present, state.selection)
    ? state.selection
    : null

export const liveProject = (state: EditorState) =>
  state.draft ?? state.history.present

export const useProject = () =>
  useSelector(editorStore, (state) => state.history.present)

export const useLiveProject = () => useSelector(editorStore, liveProject)

export const useSelection = () => useSelector(editorStore, currentSelection)
