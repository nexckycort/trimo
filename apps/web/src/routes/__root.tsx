import { createRootRoute, Outlet } from '@tanstack/react-router'
import { AgentEntry } from '@/agent/agent-entry'
import { Toaster } from '@/components/ui/sonner'

export const Route = createRootRoute({ component: Root })

function Root() {
  return (
    <>
      <Outlet />
      <Toaster position='bottom-center' />
      <AgentEntry />
    </>
  )
}
