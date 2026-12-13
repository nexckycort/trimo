import { AgentError } from '@trimo/agent'

export const renderErrorMessage = (error: unknown) => {
  if (error instanceof AgentError && error.hint)
    return `${error.message}. ${error.hint}`
  return error instanceof Error ? error.message : String(error)
}
