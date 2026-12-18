import type { TransferHostEvent } from './transfer-host'

export type TransferActivity =
  | { _tag: 'Idle' }
  | { _tag: 'Contacted' }
  | {
      _tag: 'Transferring'
      id: string
      direction: 'download' | 'upload'
      name: string
      bytes: number
      total: number
    }
  | { _tag: 'Importing'; id: string; name: string }
  | {
      _tag: 'Received'
      projectId: string
      name: string
      assetIds?: string[]
    }
  | { _tag: 'Sent'; name: string }
  | { _tag: 'Failed'; result: string }
  | { _tag: 'Locked' }

export type TransferScreenState =
  | { _tag: 'Starting' }
  | { _tag: 'NoNetwork' }
  | { _tag: 'Unsupported' }
  | {
      _tag: 'Ready'
      code: string
      url: string
      offer: string | null
      activity: TransferActivity
      networkHint: boolean
      reconnecting: boolean
    }

export type TransferStateEvent =
  | { _tag: 'Ready'; code: string; url: string; reconnecting?: boolean }
  | { _tag: 'NoNetwork' }
  | { _tag: 'Unsupported' }
  | { _tag: 'Locked' }
  | { _tag: 'Hint' }
  | { _tag: 'Restarting' }
  | { _tag: 'Contacted' }
  | { _tag: 'Host'; event: TransferHostEvent }
  | { _tag: 'TransferFinished'; name: string }
  | {
      _tag: 'TransferStarted'
      id: string
      direction: 'download' | 'upload'
      name: string
      total: number
    }
  | { _tag: 'TransferFailed'; result: string }
  | {
      _tag: 'Received'
      projectId: string
      name: string
      assetIds?: string[]
    }

export const initialTransferState: TransferScreenState = { _tag: 'Starting' }
export const TRANSFER_HINT_DELAY_MS = 30_000

export const shouldShowTransferHint = (
  state: TransferScreenState,
  elapsedMs: number
) =>
  state._tag === 'Ready' &&
  state.activity._tag === 'Idle' &&
  elapsedMs >= TRANSFER_HINT_DELAY_MS

export const reduceTransferState = (
  state: TransferScreenState,
  event: TransferStateEvent
): TransferScreenState => {
  if (event._tag === 'NoNetwork') return { _tag: 'NoNetwork' }
  if (event._tag === 'Unsupported') return { _tag: 'Unsupported' }
  if (event._tag === 'Locked')
    return state._tag === 'Ready'
      ? { ...state, activity: { _tag: 'Locked' }, networkHint: false }
      : state
  if (event._tag === 'Ready')
    return {
      _tag: 'Ready',
      code: event.code,
      url: event.url,
      offer: state._tag === 'Ready' ? state.offer : null,
      activity: { _tag: 'Idle' },
      networkHint: false,
      reconnecting: event.reconnecting ?? false,
    }
  if (state._tag !== 'Ready') return state
  if (event._tag === 'Hint')
    return state.activity._tag === 'Idle'
      ? { ...state, networkHint: true }
      : state
  if (event._tag === 'Restarting') return { ...state, reconnecting: true }
  if (event._tag === 'Contacted')
    return {
      ...state,
      networkHint: false,
      activity: { _tag: 'Contacted' },
    }
  if (event._tag === 'Received')
    return {
      ...state,
      activity: {
        _tag: 'Received',
        projectId: event.projectId,
        name: event.name,
        assetIds: event.assetIds,
      },
    }
  if (event._tag === 'TransferFinished')
    return { ...state, activity: { _tag: 'Sent', name: event.name } }
  if (event._tag === 'TransferStarted')
    return {
      ...state,
      networkHint: false,
      activity: {
        _tag: 'Transferring',
        id: event.id,
        direction: event.direction,
        name: event.name,
        bytes: 0,
        total: event.total,
      },
    }
  if (event._tag === 'TransferFailed')
    return {
      ...state,
      activity: { _tag: 'Failed', result: event.result },
    }
  const host = event.event
  if (host._tag === 'Contacted')
    return reduceTransferState(state, { _tag: 'Contacted' })
  if (host._tag === 'OfferReady') return { ...state, offer: host.manifest.name }
  if (host._tag === 'IncomingAccepted')
    return {
      ...state,
      networkHint: false,
      activity: {
        _tag: 'Transferring',
        id: `incoming/${host.id}`,
        direction: 'upload',
        name: host.manifest.name,
        bytes: Object.values(host.received).reduce(
          (sum, bytes) => sum + bytes,
          0
        ),
        total: host.manifest.files.reduce((sum, file) => sum + file.bytes, 0),
      },
    }
  if (host._tag === 'UploadAccepted')
    return {
      ...state,
      networkHint: false,
      activity: {
        _tag: 'Transferring',
        id: `upload/${host.id}.trimo`,
        direction: 'upload',
        name: host.name,
        bytes: host.received,
        total: host.bytes,
      },
    }
  if (host._tag === 'Importing')
    return {
      ...state,
      activity: {
        _tag: 'Importing',
        id: host.id,
        name: state.activity._tag === 'Transferring' ? state.activity.name : '',
      },
    }
  if (host._tag === 'Done') {
    if (host.result === 'Ok' && host.projectId) return state
    return {
      ...state,
      activity: { _tag: 'Failed', result: host.result },
    }
  }
  return state
}

export type TransferProgressEvent = {
  key: string
  direction: 'download' | 'upload'
  bytes: number
  total: number
  done: boolean
}

export type TransferProgress = {
  direction: 'download' | 'upload'
  name: string
  bytes: number
  total: number
}

type FileProgress = { completed: number; current: number; done: boolean }
type ProgressGroup = TransferProgress & { files: Map<string, FileProgress> }

export const transferProgressId = (key: string) => {
  const parts = key.split('/')
  if (parts[0] === 'incoming' && parts[1]) return `incoming/${parts[1]}`
  if (parts[0] === 'upload' && parts[1]) return `upload/${parts[1]}`
  if (parts[0] === 'offer') return 'offer'
  return key
}

export const aggregateTransferProgress = (
  group: TransferProgress,
  fileBytes: ReadonlyMap<string, FileProgress>,
  event: TransferProgressEvent
) => {
  const previous = fileBytes.get(event.key) ?? {
    completed: 0,
    current: 0,
    done: false,
  }
  const current = Math.max(
    previous.done ? 0 : previous.current,
    event.direction === 'download'
      ? event.bytes
      : Math.max(0, event.bytes - previous.completed)
  )
  const completed = previous.completed + (event.done ? current : 0)
  const nextFiles = new Map(fileBytes).set(event.key, {
    completed,
    current: event.done ? 0 : current,
    done: event.done,
  })
  return {
    progress: {
      ...group,
      direction: event.direction,
      bytes: [...nextFiles.values()].reduce(
        (sum, file) => sum + file.completed + file.current,
        0
      ),
      total: Math.max(group.total, event.total),
    },
    files: nextFiles,
  }
}

export const createTransferProgressStore = () => {
  const groups = new Map<string, ProgressGroup>()
  const listeners = new Map<string, Set<() => void>>()
  const empty: TransferProgress = {
    direction: 'upload',
    name: '',
    bytes: 0,
    total: 0,
  }
  const notify = (id: string) =>
    listeners.get(id)?.forEach((listener) => listener())

  return {
    begin: (
      id: string,
      progress: TransferProgress,
      received: Record<string, number> = {}
    ) => {
      const files = new Map(
        Object.entries(received).map(([path, bytes]) => [
          progressKey(id, path),
          { completed: bytes, current: 0, done: true },
        ])
      )
      groups.set(id, {
        ...progress,
        files,
        bytes: [...files.values()].reduce(
          (sum, file) => sum + file.completed,
          0
        ),
      })
      notify(id)
    },
    update: (event: TransferProgressEvent, fallback: TransferProgress) => {
      const id = transferProgressId(event.key)
      const group = groups.get(id) ?? { ...fallback, files: new Map() }
      const result = aggregateTransferProgress(group, group.files, event)
      groups.set(id, { ...result.progress, files: result.files })
      notify(id)
      return { id, progress: result.progress }
    },
    get: (id: string) => groups.get(id) ?? empty,
    subscribe: (id: string, listener: () => void) => {
      const group = listeners.get(id) ?? new Set()
      group.add(listener)
      listeners.set(id, group)
      return () => {
        group.delete(listener)
        if (group.size === 0) listeners.delete(id)
      }
    },
    clear: () => {
      groups.clear()
      listeners.forEach((group) => group.forEach((listener) => listener()))
    },
  }
}

const progressKey = (id: string, path: string) =>
  id === 'offer'
    ? `offer/${path}`
    : id.startsWith('upload/')
      ? id
      : `${id}/${path}`
