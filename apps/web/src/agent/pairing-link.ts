import { parsePairing } from '@trimo/agent'
import { agentStore, setAgentState, type Pairing } from './agent-store'

export const PAIRING_STORAGE_KEY = 'trimo.agent'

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
  if (found.hadPairing) {
    browser.history.replaceState(null, '', found.cleanUrl)
    setAgentState({
      status: found.pairing ? 'consent' : 'idle',
      pairing: found.pairing,
    })
    return found.pairing
  }
  const saved = parsePairing(readSavedPairing(browser.sessionStorage))
  if (saved) setAgentState({ status: 'resume', pairing: saved })
  return saved
}

const readSavedPairing = (storage: Pick<Storage, 'getItem'>) => {
  try {
    return storage.getItem(PAIRING_STORAGE_KEY) ?? ''
  } catch {
    return ''
  }
}

export const currentPairing = () => agentStore.state.pairing
