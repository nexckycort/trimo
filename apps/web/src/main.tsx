import { createRouter, RouterProvider } from '@tanstack/react-router'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { agentStore } from '@/agent/agent-store'
import { connectSavedPairing } from '@/agent/connection'
import { setAgentCommandHandlers } from '@/agent/dispatch'
import { readPairingLink } from '@/agent/pairing-link'
import { language } from '@/i18n/strings'
import { unsupportedReason } from '@/support/unsupported-reason'
import { UnsupportedScreen } from '@/support/unsupported-screen'
import { followThemePreference } from '@/theme/theme-preference'
import { routeTree } from './routeTree.gen'
import './index.css'

readPairingLink()
if (agentStore.state.status === 'resume') void connectSavedPairing()
void import('@/agent/commands/registry').then(({ commandHandlers }) =>
  setAgentCommandHandlers(commandHandlers)
)

const router = createRouter({ routeTree })

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router
  }
}

followThemePreference()
document.documentElement.lang = language
const reason = unsupportedReason(globalThis)
if (import.meta.env.VITE_E2E === 'true') void import('./e2e-handle')

createRoot(document.getElementById('root') ?? document.body).render(
  <StrictMode>
    {reason ? (
      <UnsupportedScreen reason={reason} />
    ) : (
      <RouterProvider router={router} />
    )}
  </StrictMode>
)
