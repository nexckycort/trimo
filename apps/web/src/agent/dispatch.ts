import {
  AgentError,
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
  send: (message: unknown) => void
) => {
  const active = new Map<string, AbortController>()
  const activities = new Map<
    string,
    { label: string; fraction: number | null }
  >()
  const receive = async (input: unknown) => {
    const decoded = decodeServerMessage(input)
    if (decoded._tag !== 'Success') return false
    const message = decoded.success
    if (message.type === 'cancel') {
      active.get(message.id)?.abort()
      return true
    }
    if (message.type !== 'request') return true
    const controller = new AbortController()
    active.set(message.id, controller)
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
  const close = () => {
    active.forEach((controller) => controller.abort())
    active.clear()
    activities.clear()
    setAgentState({ activity: null })
  }
  return { receive, close }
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
