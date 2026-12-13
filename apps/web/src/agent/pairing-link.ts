import { AgentAccess, READ_AGENT_ACCESS } from '@trimo/agent/access'
import { formatPairing, parsePairing } from '@trimo/agent/pairing'
import { Schema } from 'effect'
import { setAgentState, type Pairing } from './agent-store'

export const PAIRING_STORAGE_KEY = 'trimo.agent'
const SavedPairing = Schema.fromJsonString(
  Schema.Struct({
    code: Schema.String,
    access: AgentAccess,
  })
)

export const savePairing = (pairing: Pairing, access: AgentAccess) => {
  try {
    sessionStorage.setItem(
      PAIRING_STORAGE_KEY,
      JSON.stringify({
        code: formatPairing(pairing.port, pairing.token),
        access,
      })
    )
  } catch {}
}

export const requestPairing = (pairing: Pairing | null) =>
  setAgentState({ pendingPairing: pairing })

export const cancelPairingRequest = () =>
  setAgentState({ pendingPairing: null })

export type PairingLink = {
  pairing: Pairing | null
  hadPairing: boolean
  cleanUrl: string
}

export const pairingFromUrl = (href: string): PairingLink => {
  const url = new URL(href)
  const fragment = new URLSearchParams(url.hash.slice(1))
  const hasFragmentPairing = fragment.has('agent')
  const hasQueryPairing = url.searchParams.has('agent')
  const raw = fragment.get('agent') ?? url.searchParams.get('agent')
  if (hasFragmentPairing) fragment.delete('agent')
  if (hasQueryPairing) url.searchParams.delete('agent')
  url.hash = fragment.size > 0 ? fragment.toString() : ''
  return {
    pairing: raw ? parsePairing(raw) : null,
    hadPairing: hasFragmentPairing || hasQueryPairing,
    cleanUrl: `${url.pathname}${url.search}${url.hash}`,
  }
}

export const parsePairingInput = (value: string) => {
  const code = parsePairing(value.trim())
  if (code) return code
  try {
    return pairingFromUrl(value.trim()).pairing
  } catch {
    return null
  }
}

export const readPairingLink = (environment?: {
  location: Pick<Location, 'href'>
  history: Pick<History, 'replaceState'>
  sessionStorage: Pick<Storage, 'getItem'>
}) => {
  const browser = environment ?? window
  const found = pairingFromUrl(browser.location.href)
  if (found.hadPairing) browser.history.replaceState(null, '', found.cleanUrl)
  const raw = readSavedPairing(() => browser.sessionStorage)
  const decoded = Schema.decodeUnknownResult(SavedPairing)(raw)
  const saved = parsePairing(
    decoded._tag === 'Success' ? decoded.success.code : raw
  )
  if (saved)
    setAgentState({
      status: 'resume',
      pairing: saved,
      access:
        decoded._tag === 'Success' ? decoded.success.access : READ_AGENT_ACCESS,
    })
  if (!found.hadPairing) return saved
  requestPairing(found.pairing)
  return found.pairing
}

const readSavedPairing = (storage: () => Pick<Storage, 'getItem'>) => {
  try {
    return storage().getItem(PAIRING_STORAGE_KEY) ?? ''
  } catch {
    return ''
  }
}
