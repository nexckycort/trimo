import { AgentError } from '@trimo/agent'

export const exportFailure = (error: unknown) =>
  error instanceof Error && /WebGPU is unavailable/i.test(error.message)
    ? new AgentError(
        'unsupported_export',
        'This browser does not have a WebGPU adapter for export'
      )
    : error
