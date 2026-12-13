import { createNexo } from '@nexckycort/nexo'
import { readPreference, writePreference } from '@/settings/preferences-storage'
import { FLAG_DEFAULTS } from './flag-defaults'

declare module '@nexckycort/nexo' {
  interface Register {
    flags: typeof FLAG_DEFAULTS
  }
}

const ERROR_REPORTS_KEY = 'trimo.errorReports'

export const nexo = createNexo({
  endpoint: import.meta.env.VITE_NEXO_URL,
  publicKey: import.meta.env.VITE_NEXO_KEY,
  enabled: import.meta.env.VITE_E2E !== 'true',
  app: {
    version: import.meta.env.VITE_TRIMO_VERSION,
    buildNumber: import.meta.env.VITE_TRIMO_COMMIT || null,
    platform: 'web',
  },
  defaults: FLAG_DEFAULTS,
  reportErrors: readPreference(ERROR_REPORTS_KEY) !== 'off',
})

export const setErrorReports = (enabled: boolean) => {
  nexo.setErrorReporting(enabled)
  writePreference(ERROR_REPORTS_KEY, enabled ? 'on' : 'off')
}

export const reportError = (
  error: unknown,
  tags: { area: string } & Record<string, string>,
  extra?: Record<string, unknown>
) => nexo.captureException(error, { tags, extra })
