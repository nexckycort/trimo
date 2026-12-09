import { AgentError } from '@trimo/agent'
import { Schema } from 'effect'
import {
  canRedo,
  canUndo,
  editorStore,
  redoEdit,
  undoEdit,
} from '@/editor/editor-store'
import type { AgentCommandHandler } from '../dispatch'
import { currentRevision } from '../revision'
import { historyResult } from './model'

const HistoryParams = Schema.Struct({
  steps: Schema.optional(
    Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 100 }))
  ),
})

export const undo: AgentCommandHandler = (params) =>
  applyHistory(params, 'undo')
export const redo: AgentCommandHandler = (params) =>
  applyHistory(params, 'redo')

const applyHistory = (params: unknown, direction: 'undo' | 'redo') => {
  const decoded = Schema.decodeUnknownResult(HistoryParams)(params)
  if (decoded._tag === 'Failure')
    throw new AgentError(
      'bad_request',
      'Invalid history request',
      String(decoded.failure)
    )
  const steps = decoded.success.steps ?? 1
  const step = direction === 'undo' ? undoEdit : redoEdit
  let applied = 0
  for (let index = 0; index < steps; index += 1) {
    const state = editorStore.state
    if (direction === 'undo' ? !canUndo(state) : !canRedo(state)) break
    step()
    applied += 1
  }
  const state = editorStore.state
  return historyResult(
    applied,
    currentRevision(),
    canUndo(state),
    canRedo(state)
  )
}
