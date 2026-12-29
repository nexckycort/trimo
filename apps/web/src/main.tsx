import { NexoErrorBoundary, NexoProvider } from '@nexckycort/nexo/react'
import { lazy, StrictMode, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import { readPairingLink } from '@/agent/pairing-link'
import { language } from '@/i18n/strings'
import { nexo } from '@/nexo/nexo'
import { CrashScreen } from '@/support/crash-screen'
import { hasGpuAdapter, unsupportedReason } from '@/support/unsupported-reason'
import { UnsupportedScreen } from '@/support/unsupported-screen'
import { followThemePreference } from '@/theme/theme-preference'
import './index.css'

readPairingLink()

const AppRouter = lazy(() => import('./app-router'))

followThemePreference()
document.documentElement.lang = language
const reason = unsupportedReason(globalThis)
if (import.meta.env.VITE_E2E === 'true') void import('./e2e-handle')

const renderCrash = ({ reset }: { reset: () => void }) => (
  <CrashScreen onRetry={reset} />
)

const root = createRoot(document.getElementById('root') ?? document.body)
const render = (gpu: boolean) =>
  root.render(
    <StrictMode>
      {reason ? (
        <UnsupportedScreen reason={reason} />
      ) : gpu ? (
        <NexoProvider client={nexo}>
          <NexoErrorBoundary fallback={renderCrash}>
            <Suspense fallback={null}>
              <AppRouter />
            </Suspense>
          </NexoErrorBoundary>
        </NexoProvider>
      ) : (
        <UnsupportedScreen reason='gpu' />
      )}
    </StrictMode>
  )

render(true)
if (!reason) {
  // A hung probe falls through to the editor, which surfaces engine errors itself.
  const settled = Promise.race([
    hasGpuAdapter({ navigator }),
    new Promise<true>((resolve) => setTimeout(resolve, 5_000, true)),
  ])
  void settled.then((available) => {
    if (!available) render(false)
  })
}
