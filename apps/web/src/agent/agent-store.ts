import { createStore } from '@tanstack/react-store'
import { READ_AGENT_ACCESS, type AgentAccess } from '@trimo/agent/access'
import type { parsePairing } from '@trimo/agent/pairing'

export type AgentStatus =
  | 'idle'
  | 'resume'
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'blocked'
  | 'replaced'
  | 'ended'

export type Pairing = NonNullable<ReturnType<typeof parsePairing>>

export type AgentState = {
  status: AgentStatus
  pairing: Pairing | null
  pendingPairing: Pairing | null
  access: AgentAccess
  activity: { label: string; fraction: number | null } | null
}

export const agentStore = createStore<AgentState>({
  status: 'idle',
  pairing: null,
  pendingPairing: null,
  access: READ_AGENT_ACCESS,
  activity: null,
})

export const setAgentState = (patch: Partial<AgentState>) =>
  agentStore.setState((state) => ({ ...state, ...patch }))
