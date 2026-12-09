import { createStore } from '@tanstack/react-store'
import type { parsePairing } from '@trimo/agent'

export type AgentStatus =
  | 'idle'
  | 'consent'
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
  activity: { label: string; fraction: number | null } | null
}

export const agentStore = createStore<AgentState>({
  status: 'idle',
  pairing: null,
  activity: null,
})

export const setAgentState = (patch: Partial<AgentState>) =>
  agentStore.setState((state) => ({ ...state, ...patch }))
