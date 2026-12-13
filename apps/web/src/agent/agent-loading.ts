import type { AgentState } from './agent-store'

export const shouldLoadAgentFeatures = (
  state: Pick<AgentState, 'status' | 'pendingPairing'>
) => state.pendingPairing !== null || state.status === 'resume'
