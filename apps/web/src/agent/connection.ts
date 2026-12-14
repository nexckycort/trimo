import {
  decodeServerMessage,
  EDITOR_FEATURES,
  PROTOCOL_VERSION,
  READ_AGENT_ACCESS,
  type AgentAccess,
} from '@trimo/agent'
import { agentStore, setAgentState, type Pairing } from './agent-store'
import { inboundStreams } from './commands/media'
import {
  agentCommandHandlers,
  createDispatcher,
  setAgentCommandHandlers,
} from './dispatch'
import { holdDryRunDirectory, sweepDryRunUploads } from './dry-run-uploads'
import {
  abortOutboundStream,
  acknowledgeOutboundStream,
  bindOutboundSender,
} from './outbound-stream'
import { PAIRING_STORAGE_KEY, savePairing } from './pairing-link'

export const createConnectGate = () => {
  let current = 0
  return {
    begin: () => ++current,
    isCurrent: (attempt: number) => attempt === current,
  }
}

const retryDelays = [500, 1_000, 2_000, 4_000, 8_000] as const
type PermissionState = 'granted' | 'prompt' | 'denied' | 'unsupported'

let socket: WebSocket | undefined
let socketAccess = READ_AGENT_ACCESS
let socketCloseHandler: ((event: CloseEvent) => void) | undefined
let dispatcher: ReturnType<typeof createDispatcher> | undefined
let retryCount = 0
let retryTimer: ReturnType<typeof setTimeout> | undefined
let stopped = true
let finalStatus: 'replaced' | 'ended' | 'blocked' | undefined
const tabId = crypto.randomUUID()
const connectGate = createConnectGate()

export const isLoopbackOrigin = (origin: string) => {
  const { protocol, hostname } = new URL(origin)
  return (
    (protocol === 'http:' || protocol === 'https:') &&
    (hostname === 'localhost' || hostname === '127.0.0.1')
  )
}

export const reconnectDelay = (attempt: number) => retryDelays[attempt]

export const readLoopbackPermission = async (
  origin: string,
  query: (name: 'loopback-network') => Promise<{ state: string }>
): Promise<PermissionState> => {
  if (isLoopbackOrigin(origin)) return 'unsupported'
  return Promise.resolve()
    .then(() => query('loopback-network'))
    .then(({ state }) =>
      state === 'granted' || state === 'prompt' || state === 'denied'
        ? state
        : 'unsupported'
    )
    .catch(() => 'unsupported')
}

export const connect = async (
  nextPairing: Pairing,
  options: { allowPrompt?: boolean } = {}
) => {
  const attempt = connectGate.begin()
  const { commandHandlers } = await import('./commands/registry')
  if (!connectGate.isCurrent(attempt)) return false
  setAgentCommandHandlers(commandHandlers)
  stopped = true
  stopSocket(false)
  stopped = false
  finalStatus = undefined
  retryCount = 0
  savePairing(nextPairing, agentStore.state.access)
  const permission = await readLoopbackPermission(location.origin, (name) =>
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Chrome exposes this permission before DOM typings do.
    navigator.permissions.query({ name: name as PermissionName })
  )
  if (!connectGate.isCurrent(attempt)) return false
  if (permission === 'denied') {
    finalStatus = 'blocked'
    setAgentState({ status: 'blocked', pairing: nextPairing })
    return false
  }
  if (permission === 'prompt' && !options.allowPrompt) {
    setAgentState({ status: 'resume', pairing: nextPairing })
    return false
  }
  await Promise.all([holdDryRunDirectory(), sweepDryRunUploads()])
  if (!connectGate.isCurrent(attempt)) return false
  window.addEventListener('pagehide', sendUnload)
  setAgentState({ status: 'connecting', pairing: nextPairing })
  openSocket(nextPairing)
  return true
}

export const disconnect = () => {
  connectGate.begin()
  stopped = true
  finalStatus = 'ended'
  window.removeEventListener('pagehide', sendUnload)
  clearTimeout(retryTimer)
  dispatcher?.close()
  dispatcher = undefined
  removeSavedPairing()
  if (socket?.readyState === WebSocket.OPEN)
    socket.send(JSON.stringify({ type: 'bye', reason: 'user' }))
  socket?.close()
  socket = undefined
  setAgentState({
    status: 'ended',
    pairing: null,
    activity: null,
    access: READ_AGENT_ACCESS,
  })
}

export const updateAgentAccess = (access: AgentAccess) => {
  const state = agentStore.state
  setAgentState({ access })
  if (state.status !== 'connected' || !state.pairing) return
  socketAccess = access
  savePairing(state.pairing, access)
  if (socket?.readyState === WebSocket.OPEN)
    socket.send(JSON.stringify({ type: 'access.changed', access }))
  dispatcher?.updateAccess()
}

export const connectSavedPairing = async (allowPrompt = false) => {
  const saved = agentStore.state.pairing
  if (!saved || !canReconnect(agentStore.state.status)) return false
  return connect(saved, { allowPrompt })
}

export const canReconnect = (status: string) =>
  !['idle', 'connected', 'connecting', 'reconnecting'].includes(status)

const openSocket = (currentPairing: Pairing) => {
  socketAccess = agentStore.state.access
  const current = new WebSocket(`ws://127.0.0.1:${currentPairing.port}/trimo`)
  current.binaryType = 'arraybuffer'
  const unbindOutbound = bindOutboundSender((data) => {
    if (current.readyState !== WebSocket.OPEN) return
    if (typeof data === 'string') {
      current.send(data)
      return
    }
    const frame = new Uint8Array(data.byteLength)
    frame.set(data)
    current.send(frame)
  })
  socket = current
  const currentDispatcher = createDispatcher(
    () => agentCommandHandlers,
    (message) => {
      if (current.readyState === WebSocket.OPEN)
        current.send(JSON.stringify(message))
    },
    () => socketAccess
  )
  dispatcher = currentDispatcher
  current.addEventListener('open', () =>
    current.send(
      JSON.stringify({
        type: 'hello',
        v: PROTOCOL_VERSION,
        token: currentPairing.token,
        commands: Object.keys(agentCommandHandlers),
        features: Object.values(EDITOR_FEATURES),
        access: socketAccess,
        app: { name: 'Trimo', tabId },
      })
    )
  )
  current.addEventListener('message', (event) => {
    if (event.data instanceof ArrayBuffer) {
      void inboundStreams
        .write(new Uint8Array(event.data))
        .then((ack) => {
          if (ack && current.readyState === WebSocket.OPEN)
            current.send(JSON.stringify({ type: 'stream.ack', ...ack }))
        })
        .catch(() => undefined)
      return
    }
    if (typeof event.data !== 'string') return
    const decoded = decodeServerMessage(parseJson(event.data))
    if (decoded._tag !== 'Success') return
    const message = decoded.success
    if (message.type === 'stream.end') {
      void inboundStreams.end(message.stream)
      return
    }
    if (message.type === 'stream.abort') {
      if (!abortOutboundStream(message.stream, message.message))
        inboundStreams.abort(message.stream, message.message)
      return
    }
    if (message.type === 'stream.ack') {
      acknowledgeOutboundStream(message.stream, message.bytes)
      return
    }
    if (message.type === 'welcome') {
      retryCount = 0
      setAgentState({ status: 'connected', pairing: currentPairing })
      return
    }
    if (message.type === 'bye') {
      finalStatus = message.reason === 'replaced' ? 'replaced' : 'ended'
      setAgentState({ status: finalStatus, pairing: currentPairing })
      current.close()
      return
    }
    void currentDispatcher.receive(message)
  })
  socketCloseHandler = (event) => {
    unbindOutbound()
    currentDispatcher.close()
    if (dispatcher === currentDispatcher) dispatcher = undefined
    if (socket === current) socket = undefined
    if (
      stopped ||
      finalStatus ||
      event.code === 4400 ||
      event.code === 4401 ||
      event.code === 4409
    ) {
      if (!stopped && !finalStatus)
        setAgentState({ status: event.code === 4409 ? 'replaced' : 'ended' })
      return
    }
    scheduleReconnect(currentPairing)
  }
  current.addEventListener('close', socketCloseHandler)
}

const scheduleReconnect = (currentPairing: Pairing) => {
  const delay = reconnectDelay(retryCount)
  if (delay === undefined) {
    finalStatus = 'ended'
    setAgentState({ status: 'ended', pairing: currentPairing })
    return
  }
  retryCount += 1
  setAgentState({ status: 'reconnecting', pairing: currentPairing })
  retryTimer = setTimeout(() => {
    if (!stopped && !finalStatus) openSocket(currentPairing)
  }, delay)
}

const stopSocket = (removePairing: boolean) => {
  clearTimeout(retryTimer)
  dispatcher?.close()
  dispatcher = undefined
  if (socket && socketCloseHandler)
    socket.removeEventListener('close', socketCloseHandler)
  socketCloseHandler = undefined
  socket?.close()
  socket = undefined
  if (removePairing) removeSavedPairing()
}

const sendUnload = () => {
  if (socket?.readyState === WebSocket.OPEN)
    socket.send(JSON.stringify({ type: 'bye', reason: 'unload' }))
  stopped = true
  socket?.close()
}

const parseJson = (value: string) => {
  try {
    return JSON.parse(value) as unknown
  } catch {
    return undefined
  }
}

const removeSavedPairing = () => {
  try {
    sessionStorage.removeItem(PAIRING_STORAGE_KEY)
  } catch {}
}
