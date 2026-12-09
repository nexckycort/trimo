import { useSelector } from '@tanstack/react-store'
import { lazy, Suspense } from 'react'
import { agentStore } from './agent-store'

const AgentPanel = lazy(() => import('./agent-panel'))

export function AgentEntry() {
  const status = useSelector(agentStore, (state) => state.status)
  if (status === 'idle') return null
  return (
    <Suspense fallback={null}>
      <AgentPanel />
    </Suspense>
  )
}
