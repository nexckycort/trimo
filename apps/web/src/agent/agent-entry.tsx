import { useSelector } from '@tanstack/react-store'
import { lazy, Suspense, useEffect, useRef } from 'react'
import { shouldLoadAgentFeatures } from './agent-loading'
import { agentStore } from './agent-store'

const AgentPanel = lazy(() => import('./agent-panel'))

export function AgentEntry() {
  const status = useSelector(agentStore, (state) => state.status)
  const pending = useSelector(agentStore, (state) => state.pendingPairing)
  const loaded = useRef(false)
  useEffect(() => {
    if (
      !shouldLoadAgentFeatures({ status, pendingPairing: pending }) ||
      loaded.current
    )
      return
    loaded.current = true
    void Promise.all([
      import('./connection'),
      import('./commands/registry'),
    ]).then(([{ connectSavedPairing }]) => {
      if (agentStore.state.status === 'resume') void connectSavedPairing()
    })
  }, [status, pending])
  if (status === 'idle' && !pending) return null
  return (
    <Suspense fallback={null}>
      <AgentPanel />
    </Suspense>
  )
}
