import {
  decodeStoryboard,
  encodeStoryboard,
  type Shot,
  SHOT_STATUSES,
  type ShotStatus,
} from '@trimo/core'
import { create } from 'zustand'
import { strings } from '@/i18n/strings'
import { reportError } from '@/lib/nexo'
import { readStoryboard, writeStoryboard } from '@/lib/storyboard-storage'

type Board = ReturnType<typeof decodeStoryboard>

const initial: {
  projectId: string | null
  board: 'loading' | Board | { _tag: 'ReadFailed' }
  filter: 'all' | ShotStatus
  editing: 'new' | Shot | null
  removing: Shot | null
  resetting: boolean
  error: string
} = {
  projectId: null,
  board: 'loading',
  filter: 'all',
  editing: null,
  removing: null,
  resetting: false,
  error: '',
}

export const useStoryboard = create<typeof initial>()(() => initial)

let writes: Promise<void> = Promise.resolve()
let saved: Board = { _tag: 'Ok', shots: [] }

export const resetStoryboard = () => useStoryboard.setState(initial)

export const openStoryboard = (projectId: string) => {
  const state = useStoryboard.getState()
  if (
    state.projectId === projectId &&
    state.board !== 'loading' &&
    state.board._tag === 'Ok'
  )
    return
  useStoryboard.setState({ ...initial, projectId })
  void writes
    .then(() => readStoryboard(projectId))
    .then(decodeStoryboard, (error) => {
      reportError(error, { area: 'storyboard-read' })
      return { _tag: 'ReadFailed' as const }
    })
    .then((board) => {
      if (useStoryboard.getState().projectId !== projectId) return
      if (board._tag !== 'ReadFailed') saved = board
      useStoryboard.setState({ board })
    })
}

export const setFilter = (value: string) =>
  useStoryboard.setState({
    filter: SHOT_STATUSES.find((status) => status === value) ?? 'all',
  })

export const commitShots = (next: readonly Shot[]) => {
  const state = useStoryboard.getState()
  const projectId = state.projectId
  if (
    !projectId ||
    state.board === 'loading' ||
    state.board._tag === 'ReadFailed'
  )
    return
  useStoryboard.setState({ board: { _tag: 'Ok', shots: next }, error: '' })
  const write: Promise<void> = writes
    .then(() => writeStoryboard(projectId, encodeStoryboard(next)))
    .then(
      () => {
        if (useStoryboard.getState().projectId === projectId)
          saved = { _tag: 'Ok', shots: next }
      },
      (error) => {
        reportError(error, { area: 'storyboard-save' })
        if (writes !== write) return
        if (useStoryboard.getState().projectId !== projectId) return
        useStoryboard.setState({
          board: saved,
          error: strings.storyboard.cannotSave,
        })
      }
    )
  writes = write
}
