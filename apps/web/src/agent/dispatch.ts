import {
  accessError,
  AgentError,
  FULL_AGENT_ACCESS,
  type AgentAccess,
  decodeServerMessage,
  ERROR_CODES,
  type ErrorCode,
} from '@trimo/agent'
import { setAgentState } from './agent-store'

export type AgentCommandContext = {
  requestId: string
  signal: AbortSignal
  progress: (fraction: number, message?: string) => void
}

export type AgentCommandHandler = (
  params: unknown,
  context: AgentCommandContext
) => unknown

export type AgentCommandHandlers = Readonly<Record<string, AgentCommandHandler>>

export let agentCommandHandlers: AgentCommandHandlers = {}

export const setAgentCommandHandlers = (handlers: AgentCommandHandlers) => {
  agentCommandHandlers = handlers
}

export const createDispatcher = (
  handlers: AgentCommandHandlers | (() => AgentCommandHandlers),
  send: (message: unknown) => void,
  access: () => AgentAccess = () => FULL_AGENT_ACCESS
) => {
  const active = new Map<
    string,
    { controller: AbortController; command: string }
  >()
  const activities = new Map<
    string,
    { label: string; fraction: number | null }
  >()
  const receive = async (input: unknown) => {
    const decoded = decodeServerMessage(input)
    if (decoded._tag !== 'Success') return false
    const message = decoded.success
    if (message.type === 'cancel') {
      active.get(message.id)?.controller.abort()
      return true
    }
    if (message.type !== 'request') return true
    const controller = new AbortController()
    active.set(message.id, { controller, command: message.command })
    try {
      const handler = (typeof handlers === 'function' ? handlers() : handlers)[
        message.command
      ]
      if (!handler)
        throw new AgentError(
          'unsupported_command',
          `Unsupported editor command: ${message.command}`,
          'Update trimo-mcp'
        )
      const denied = accessError(message.command, access())
      if (denied) throw denied
      const result = await handler(message.params, {
        requestId: message.id,
        signal: controller.signal,
        progress: (progress, note) => {
          const activity = { label: note ?? 'Working', fraction: progress }
          activities.delete(message.id)
          activities.set(message.id, activity)
          setAgentState({ activity })
          send({
            type: 'progress',
            id: message.id,
            progress,
            ...(note && { message: note }),
          })
        },
      })
      if (!controller.signal.aborted)
        send({ type: 'response', id: message.id, ok: true, result })
    } catch (error) {
      if (!controller.signal.aborted)
        send({
          type: 'response',
          id: message.id,
          ok: false,
          error: errorDetails(error),
        })
    } finally {
      active.delete(message.id)
      activities.delete(message.id)
      setAgentState({ activity: [...activities.values()].at(-1) ?? null })
    }
    return true
  }
  const updateAccess = () => {
    active.forEach((request, id) => {
      const denied = accessError(request.command, access())
      if (!denied || request.controller.signal.aborted) return
      request.controller.abort()
      send({ type: 'response', id, ok: false, error: errorDetails(denied) })
    })
  }
  const close = () => {
    active.forEach((request) => request.controller.abort())
    active.clear()
    activities.clear()
    setAgentState({ activity: null })
  }
  return { receive, close, updateAccess }
}

const errorDetails = (error: unknown) => {
  if (error instanceof AgentError)
    return {
      code: error.code,
      message: error.message,
      ...(error.hint && { hint: error.hint }),
    }
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? error.code
      : undefined
  return {
    code: isErrorCode(code) ? code : 'internal',
    message: error instanceof Error ? error.message : 'Unexpected editor error',
  }
}

const isErrorCode = (value: unknown): value is ErrorCode =>
  typeof value === 'string' && ERROR_CODES.some((code) => code === value)
